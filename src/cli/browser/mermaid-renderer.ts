import './strictCsp'

import mermaid from 'mermaid'

import { buildMermaidErrorDiagnostic } from '../../core/mermaid/errorDiagnostics'
import { rasterizeMermaidSvgToPng } from '../../core/mermaid/rasterizePng'
import {
  ensureMermaidElkLayout,
  normalizeMermaidSource,
  planMermaidLayout,
  prepareMermaidRenderSource,
} from '../../core/mermaid/renderPreparation'
import {
  parseMermaidRenderJob,
  type MermaidBrowserRenderFailure,
  type MermaidRenderJob,
} from '../rendering/renderProtocol'

const SESSION_HEADER = 'X-Typograph-Session'

type BrowserRenderOutcome =
  | {
      readonly ok: true
      readonly blob: Blob
      readonly height: number
      readonly layoutEngine: 'elk' | 'mermaid'
      readonly width: number
    }
  | { readonly ok: false; readonly error: MermaidBrowserRenderFailure }

function readSessionToken(): string | undefined {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token')
  return token && /^[A-Za-z0-9_-]{16,256}$/.test(token) ? token : undefined
}

function sessionToken(): string {
  const token = readSessionToken()
  if (!token) throw new Error('Renderer session URL is missing a valid token.')
  return token
}

async function responseError(response: Response): Promise<Error> {
  const detail = (await response.text()).trim()
  return new Error(detail || `Renderer server returned HTTP ${response.status}`)
}

async function loadJob(token: string): Promise<MermaidRenderJob> {
  const response = await fetch('/api/render-job', {
    cache: 'no-store',
    credentials: 'omit',
    headers: { [SESSION_HEADER]: token },
  })
  if (!response.ok) throw await responseError(response)
  const job = parseMermaidRenderJob((await response.json()) as unknown)
  if (!job) throw new Error('Renderer server provided an invalid render job.')
  return job
}

async function renderMermaid(job: MermaidRenderJob): Promise<BrowserRenderOutcome> {
  const source = normalizeMermaidSource(job.source)
  const layoutPlan = planMermaidLayout(source)
  const hasElkLayout = layoutPlan.needsElkSupport ? await ensureMermaidElkLayout(mermaid) : false
  if (layoutPlan.needsElkSupport && !hasElkLayout) {
    return {
      ok: false,
      error: {
        code: 'elk-layout-unavailable',
        message:
          'The packaged ELK layout engine could not be loaded. Reinstall this exact CLI version and try again.',
      },
    }
  }

  const darkMode = job.theme === 'dark'
  mermaid.initialize({
    darkMode,
    securityLevel: 'strict',
    startOnLoad: false,
    suppressErrorRendering: true,
    theme: job.theme,
  })
  const renderSource = prepareMermaidRenderSource({
    darkMode,
    hasElkLayout,
    plan: layoutPlan,
    theme: job.theme,
  })

  let svg: string
  try {
    await mermaid.parse(source)
    const rendered = await mermaid.render(`typograph-render-${crypto.randomUUID()}`, renderSource)
    svg = rendered.svg
  } catch (error) {
    const diagnostic = buildMermaidErrorDiagnostic(error, source)
    return {
      ok: false,
      error: {
        code: 'mermaid-invalid',
        diagnostic,
        message: diagnostic.message,
      },
    }
  }

  const rasterized = await rasterizeMermaidSvgToPng({
    background: job.background,
    scale: job.scale,
    svgMarkup: svg,
  })
  if (!rasterized.ok) return rasterized
  return {
    ok: true,
    blob: rasterized.value.blob,
    height: rasterized.value.height,
    layoutEngine: layoutPlan.needsElkSupport ? 'elk' : 'mermaid',
    width: rasterized.value.width,
  }
}

async function postFailure(token: string, error: MermaidBrowserRenderFailure): Promise<void> {
  const response = await fetch('/api/render-failure', {
    body: JSON.stringify(error),
    cache: 'no-store',
    credentials: 'omit',
    headers: {
      'Content-Type': 'application/json',
      [SESSION_HEADER]: token,
    },
    method: 'POST',
  })
  if (!response.ok) throw await responseError(response)
}

async function postPng(
  token: string,
  outcome: Extract<BrowserRenderOutcome, { ok: true }>
): Promise<void> {
  const response = await fetch('/api/render-result', {
    body: outcome.blob,
    cache: 'no-store',
    credentials: 'omit',
    headers: {
      'Content-Type': 'image/png',
      'X-Typograph-Layout-Engine': outcome.layoutEngine,
      [SESSION_HEADER]: token,
    },
    method: 'POST',
  })
  if (!response.ok) throw await responseError(response)
}

async function run(): Promise<void> {
  const token = sessionToken()
  const job = await loadJob(token)
  const outcome = await renderMermaid(job)
  if (outcome.ok) {
    await postPng(token, outcome)
    document.body.dataset.renderStatus = 'complete'
    return
  }
  await postFailure(token, outcome.error)
  document.body.dataset.renderStatus = 'failed'
}

try {
  await run()
} catch (error) {
  const token = readSessionToken()
  if (token) {
    await postFailure(token, {
      code: 'rasterization-failed',
      message: `Renderer runtime failed: ${error instanceof Error ? error.message : String(error)}`,
    }).catch(() => undefined)
  }
  document.body.dataset.renderStatus = 'failed'
}
