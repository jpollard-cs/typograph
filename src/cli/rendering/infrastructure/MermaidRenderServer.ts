import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

import {
  applyLoopbackSecurityHeaders,
  assertSafeRequestTarget,
  assertSameOriginMutation,
  closeLoopbackServer,
  hasValidSessionToken,
  HttpError,
  listenOnLoopback,
  readBoundedRequestBody,
  sendLoopbackResponse,
} from '../../loopbackHttp'
import { loadVerifiedRuntimeAssets } from '../../runtimeAssets'
import {
  parseMermaidBrowserRenderFailure,
  type MermaidBrowserRenderFailure,
  type MermaidRenderJob,
} from '../renderProtocol'

import type { RenderedMermaidPng } from '../application/ports'

const ENTRY_PATH = '/mermaid-renderer.html'
const MAX_RENDER_FAILURE_BYTES = 64 * 1024
const MAX_RENDERED_PNG_BYTES = 64 * 1024 * 1024
const MAX_RENDERED_PNG_DIMENSION = 16_384
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

export type MermaidRenderServerOutcome =
  | { readonly ok: true; readonly value: RenderedMermaidPng }
  | { readonly ok: false; readonly error: MermaidBrowserRenderFailure }

export interface MermaidRenderServer {
  readonly origin: string
  readonly outcome: Promise<MermaidRenderServerOutcome>
  readonly server: Server
  readonly url: string
  close(): Promise<void>
}

function parsePng(bytes: Buffer, layoutEngine: string | undefined): RenderedMermaidPng {
  if (
    bytes.byteLength < 24 ||
    !bytes.subarray(0, PNG_SIGNATURE.byteLength).equals(PNG_SIGNATURE) ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new HttpError(400, 'Renderer returned an invalid PNG')
  }
  const width = bytes.readUInt32BE(16)
  const height = bytes.readUInt32BE(20)
  if (
    width === 0 ||
    height === 0 ||
    width > MAX_RENDERED_PNG_DIMENSION ||
    height > MAX_RENDERED_PNG_DIMENSION
  ) {
    throw new HttpError(400, 'Renderer returned invalid PNG dimensions')
  }
  if (layoutEngine !== 'elk' && layoutEngine !== 'mermaid') {
    throw new HttpError(400, 'Renderer did not identify its layout engine')
  }
  return { bytes, height, layoutEngine, width }
}

function mediaType(request: IncomingMessage): string {
  return request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() ?? ''
}

export async function startMermaidRenderServer(request: {
  job: MermaidRenderJob
  runtimeDirectory: string
  sessionToken?: string
}): Promise<MermaidRenderServer> {
  const assets = await loadVerifiedRuntimeAssets(request.runtimeDirectory)
  if (!assets.has(ENTRY_PATH)) throw new Error('CLI runtime is missing mermaid-renderer.html')

  const sessionToken = request.sessionToken ?? randomBytes(32).toString('base64url')
  const jobJson = JSON.stringify(request.job)
  let expectedHost = ''
  let expectedOrigin = ''
  let settled = false
  let resolveOutcome: (outcome: MermaidRenderServerOutcome) => void = () => undefined
  const outcome = new Promise<MermaidRenderServerOutcome>((resolve) => {
    resolveOutcome = resolve
  })

  const settle = (value: MermaidRenderServerOutcome): void => {
    if (settled) throw new HttpError(409, 'Render job is already complete')
    settled = true
    resolveOutcome(value)
  }

  const handleApiRequest = async (
    requestMessage: IncomingMessage,
    response: ServerResponse,
    pathname: string
  ): Promise<boolean> => {
    if (!pathname.startsWith('/api/')) return false
    if (!hasValidSessionToken(requestMessage, sessionToken)) {
      throw new HttpError(401, 'Invalid session')
    }

    if (pathname === '/api/render-job') {
      if (requestMessage.method !== 'GET') {
        response.setHeader('Allow', 'GET')
        throw new HttpError(405, 'Method not allowed')
      }
      sendLoopbackResponse(response, 200, jobJson, 'application/json; charset=utf-8')
      return true
    }

    if (pathname !== '/api/render-result' && pathname !== '/api/render-failure') {
      throw new HttpError(404, 'Not found')
    }
    if (requestMessage.method !== 'POST') {
      response.setHeader('Allow', 'POST')
      throw new HttpError(405, 'Method not allowed')
    }
    assertSameOriginMutation(requestMessage, expectedOrigin)

    if (pathname === '/api/render-result') {
      if (mediaType(requestMessage) !== 'image/png') {
        throw new HttpError(415, 'Expected image/png')
      }
      const bytes = await readBoundedRequestBody(requestMessage, MAX_RENDERED_PNG_BYTES)
      const rendered = parsePng(
        bytes,
        typeof requestMessage.headers['x-typograph-layout-engine'] === 'string'
          ? requestMessage.headers['x-typograph-layout-engine']
          : undefined
      )
      settle({ ok: true, value: rendered })
      sendLoopbackResponse(response, 204)
      return true
    }

    if (mediaType(requestMessage) !== 'application/json') {
      throw new HttpError(415, 'Expected application/json')
    }
    const body = await readBoundedRequestBody(requestMessage, MAX_RENDER_FAILURE_BYTES)
    let parsed: unknown
    try {
      parsed = JSON.parse(body.toString('utf8')) as unknown
    } catch {
      throw new HttpError(400, 'Renderer returned malformed failure data')
    }
    const error = parseMermaidBrowserRenderFailure(parsed)
    if (!error) throw new HttpError(400, 'Renderer returned invalid failure data')
    settle({ ok: false, error })
    sendLoopbackResponse(response, 204)
    return true
  }

  const handleRequest = async (requestMessage: IncomingMessage, response: ServerResponse) => {
    try {
      if (requestMessage.headers.host !== expectedHost) {
        throw new HttpError(421, 'Unexpected Host header')
      }
      const rawTarget = requestMessage.url ?? '/'
      assertSafeRequestTarget(rawTarget)
      const requestUrl = new URL(rawTarget, expectedOrigin)
      if (await handleApiRequest(requestMessage, response, requestUrl.pathname)) return

      if (requestMessage.method !== 'GET' && requestMessage.method !== 'HEAD') {
        response.setHeader('Allow', 'GET, HEAD')
        throw new HttpError(405, 'Method not allowed')
      }
      if (requestUrl.search) throw new HttpError(404, 'Not found')

      const assetPath = requestUrl.pathname === '/' ? ENTRY_PATH : requestUrl.pathname
      if (assetPath.endsWith('.html') && assetPath !== ENTRY_PATH) {
        throw new HttpError(404, 'Not found')
      }
      const asset = assets.get(assetPath)
      if (!asset) throw new HttpError(404, 'Not found')
      if (requestMessage.method === 'HEAD') {
        applyLoopbackSecurityHeaders(response)
        response.statusCode = 200
        response.setHeader('Content-Length', asset.body.byteLength)
        response.setHeader('Content-Type', asset.contentType)
        response.end()
        return
      }
      sendLoopbackResponse(response, 200, asset.body, asset.contentType)
    } catch (error) {
      if (response.headersSent) {
        response.destroy()
        return
      }
      if (error instanceof HttpError) {
        sendLoopbackResponse(response, error.status, `${error.message}\n`)
        return
      }
      console.error('Unexpected Mermaid renderer server error', error)
      sendLoopbackResponse(response, 500, 'Internal server error\n')
    }
  }

  const server = createServer((requestMessage, response) => {
    void handleRequest(requestMessage, response)
  })
  const listening = await listenOnLoopback(server, 0)
  expectedHost = listening.host
  expectedOrigin = listening.origin

  return {
    close: () => closeLoopbackServer(server),
    origin: listening.origin,
    outcome,
    server,
    url: `${listening.origin}/#token=${encodeURIComponent(sessionToken)}`,
  }
}
