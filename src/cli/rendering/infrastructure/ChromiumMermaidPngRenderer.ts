import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { resolveBrowserExecutable } from './browserExecutable'
import { startMermaidRenderServer } from './MermaidRenderServer'
import { failure, success, type UseCaseResult } from '../../shared/application/result'

import type { MermaidRenderServer, MermaidRenderServerOutcome } from './MermaidRenderServer'
import type { MermaidPngRenderer, MermaidSource, RenderedMermaidPng } from '../application/ports'
import type {
  BrowserSelection,
  MermaidPngBackground,
  RenderMermaidPngFailure,
  TMermaidTheme,
} from '../domain/mermaidPng'

type BrowserRaceOutcome =
  | { readonly kind: 'rendered'; readonly outcome: MermaidRenderServerOutcome }
  | { readonly kind: 'browser-error'; readonly error: Error }
  | { readonly kind: 'browser-exit'; readonly code: number | null; readonly signal: string | null }
  | { readonly kind: 'timeout' }

type CleanupResource = 'browser' | 'profile directory' | 'render server'

interface CleanupFailure {
  readonly cause: unknown
  readonly resource: CleanupResource
}

const PROFILE_REMOVAL_MAX_RETRIES = 5
const PROFILE_REMOVAL_RETRY_DELAY_MS = 100

function browserArguments(profileDirectory: string, url: string): string[] {
  return [
    '--headless=new',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-features=MediaRouter,OptimizationHints,Translate',
    '--disable-sync',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--metrics-recording-only',
    '--no-default-browser-check',
    '--no-first-run',
    '--password-store=basic',
    '--use-mock-keychain',
    `--user-data-dir=${profileDirectory}`,
    '--window-size=1280,720',
    url,
  ]
}

function captureStderr(child: ChildProcess): () => string {
  let stderr = ''
  child.stderr?.setEncoding('utf8')
  child.stderr?.on('data', (chunk: string) => {
    if (stderr.length < 32_768) stderr += chunk.slice(0, 32_768 - stderr.length)
  })
  return () => stderr.trim()
}

function browserLifecycle(child: ChildProcess): Promise<BrowserRaceOutcome> {
  return new Promise((resolve) => {
    child.once('error', (error) => resolve({ kind: 'browser-error', error }))
    child.once('exit', (code, signal) => resolve({ kind: 'browser-exit', code, signal }))
  })
}

async function stopBrowser(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await Promise.race([
    new Promise<void>((resolve) => child.once('exit', () => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, 2_000)),
  ])
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL')
    await Promise.race([
      new Promise<void>((resolve) => child.once('exit', () => resolve())),
      new Promise<void>((resolve) => setTimeout(resolve, 1_000)),
    ])
  }
}

async function cleanupRendererResources(request: {
  child?: ChildProcess
  profileDirectory?: string
  server?: MermaidRenderServer
}): Promise<void> {
  const failures: CleanupFailure[] = []
  if (request.child) {
    try {
      await stopBrowser(request.child)
    } catch (error) {
      failures.push({ cause: error, resource: 'browser' })
    }
  }
  if (request.server) {
    try {
      await request.server.close()
    } catch (error) {
      failures.push({ cause: error, resource: 'render server' })
    }
  }
  if (request.profileDirectory) {
    try {
      await rm(request.profileDirectory, {
        force: true,
        maxRetries: PROFILE_REMOVAL_MAX_RETRIES,
        recursive: true,
        retryDelay: PROFILE_REMOVAL_RETRY_DELAY_MS,
      })
    } catch (error) {
      failures.push({ cause: error, resource: 'profile directory' })
    }
  }
  if (failures.length > 0) {
    const details = failures
      .map(({ cause, resource }) =>
        `${resource}: ${cause instanceof Error ? cause.message : String(cause)}`.trim()
      )
      .join('; ')
    throw new AggregateError(
      failures.map(({ cause }) => cause),
      `Mermaid renderer cleanup failed (${details})`
    )
  }
}

function mapRenderFailure(
  outcome: Extract<MermaidRenderServerOutcome, { ok: false }>,
  source: MermaidSource
): RenderMermaidPngFailure {
  if (outcome.error.code === 'mermaid-invalid') {
    return {
      code: 'mermaid-invalid',
      diagnostic: outcome.error.diagnostic,
      filePath: source.filePath,
      message: outcome.error.message,
    }
  }
  return outcome.error
}

export class ChromiumMermaidPngRenderer implements MermaidPngRenderer {
  readonly #env: NodeJS.ProcessEnv
  readonly #platform: NodeJS.Platform
  readonly #runtimeDirectory: string
  readonly #timeoutMs: number

  constructor(request: {
    env: NodeJS.ProcessEnv
    platform: NodeJS.Platform
    runtimeDirectory: string
    timeoutMs: number
  }) {
    this.#env = request.env
    this.#platform = request.platform
    this.#runtimeDirectory = request.runtimeDirectory
    this.#timeoutMs = request.timeoutMs
  }

  async render(request: {
    background: MermaidPngBackground
    browser: BrowserSelection
    scale: number
    source: MermaidSource
    theme: TMermaidTheme
  }): Promise<UseCaseResult<RenderedMermaidPng, RenderMermaidPngFailure>> {
    const executable = await resolveBrowserExecutable({
      env: this.#env,
      platform: this.#platform,
      selection: request.browser,
    })
    if (!executable.ok) return executable

    let child: ChildProcess | undefined
    let profileDirectory: string | undefined
    let server: MermaidRenderServer | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined

    try {
      server = await startMermaidRenderServer({
        job: {
          background: request.background,
          scale: request.scale,
          source: request.source.text,
          theme: request.theme,
        },
        runtimeDirectory: this.#runtimeDirectory,
      })
      profileDirectory = await mkdtemp(path.join(tmpdir(), 'typograph-mermaid-render-'))
      child = spawn(executable.value, browserArguments(profileDirectory, server.url), {
        env: { ...this.#env, HOME: profileDirectory },
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
      })
      const stderr = captureStderr(child)
      const raced = await Promise.race<BrowserRaceOutcome>([
        server.outcome.then((outcome) => ({ kind: 'rendered', outcome })),
        browserLifecycle(child),
        new Promise((resolve) => {
          timeout = setTimeout(() => resolve({ kind: 'timeout' }), this.#timeoutMs)
        }),
      ])
      if (raced.kind === 'rendered') {
        return raced.outcome.ok
          ? success(raced.outcome.value)
          : failure(mapRenderFailure(raced.outcome, request.source))
      }
      if (raced.kind === 'timeout') {
        return failure<RenderMermaidPngFailure>({
          code: 'render-timeout',
          message: `Mermaid rendering exceeded ${Math.ceil(this.#timeoutMs / 1000)} seconds. Simplify the diagram or try again.`,
        })
      }
      const detail = stderr()
      return failure<RenderMermaidPngFailure>({
        code: 'browser-launch-failed',
        message:
          raced.kind === 'browser-error'
            ? `Unable to launch Chromium: ${raced.error.message}`
            : `Chromium exited before rendering completed (code ${raced.code ?? 'unknown'}, signal ${raced.signal ?? 'none'})${detail ? `: ${detail}` : '.'}`,
      })
    } finally {
      if (timeout) clearTimeout(timeout)
      await cleanupRendererResources({ child, profileDirectory, server })
    }
  }
}
