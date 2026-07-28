import { parseAllowedRemoteDocumentUrl } from './allowedHosts'
import { parseBlockSelector, type ParsedBlockSelector } from './blockSelector'

/** Mirrors supported `UserPreferences.colorVisionMode` values. */
export type ShareCvdParam = 'default' | 'red-green' | 'blue-yellow'

export type ShareThemeParam = 'light' | 'dark'

export interface BuildShareLinkOptions {
  /**
   * Site origin or full page URL, e.g. `https://typograph.dev`,
   * `http://localhost:5173`, or `https://user.github.io/typograph/?url=…`.
   * Path is preserved so subpath deploys (GitHub Pages) keep working.
   */
  siteOrigin: string
  /** Public raw document URL (must pass the remote allowlist). */
  documentUrl: string
  /** Optional SRI digest, e.g. `sha256-<base64>`. */
  integrity?: string
  /** Stable node id to select after open. */
  node?: string
  /**
   * Diagram focus within the node markdown, e.g. `mermaid:0`,
   * `typograph-chart:1`, or line fallback `L12`.
   */
  block?: string
  /** Force light/dark app theme for the shared view. */
  theme?: ShareThemeParam
  /** Color-vision preference when already supported by the app. */
  cvd?: ShareCvdParam
  /** Chrome-light iframe / embed mode. */
  embed?: boolean
}

export interface ShareQueryParams {
  url: string | null
  integrity: string | null
  node: string | null
  block: string | null
  parsedBlock: ParsedBlockSelector | null
  theme: ShareThemeParam | null
  cvd: ShareCvdParam | null
  embed: boolean
}

function parseThemeParam(raw: string | null): ShareThemeParam | null {
  if (raw === 'light' || raw === 'dark') return raw
  return null
}

function parseCvdParam(raw: string | null): ShareCvdParam | null {
  if (raw === 'default' || raw === 'red-green' || raw === 'blue-yellow') return raw
  return null
}

function parseEmbedParam(raw: string | null): boolean {
  if (raw === null) return false
  const normalized = raw.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

/**
 * Normalize a site URL to the shareable app base (`origin` + directory path).
 * Preserves subpath deploys (e.g. GitHub Pages `/typograph/`) and ignores
 * query/hash from the current page. Strips a trailing `index.html`.
 */
export function resolveShareSiteBase(siteUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(siteUrl)
  } catch {
    throw new Error('Invalid site URL for share link.')
  }

  let path = parsed.pathname || '/'
  if (path.endsWith('/index.html')) {
    path = path.slice(0, -'index.html'.length)
  } else if (path.endsWith('index.html')) {
    path = `${path.slice(0, -'index.html'.length)}/`
  } else {
    const lastSegment = path.split('/').pop() ?? ''
    // Only strip real file-like segments (e.g. app.js). Keep versioned dirs
    // (`/v1.2`) and dotted directory names (`.well-known`).
    if (looksLikeFileSegment(lastSegment)) {
      path = `${path.slice(0, path.lastIndexOf('/') + 1)}`
    }
  }

  if (!path.endsWith('/')) {
    path = `${path}/`
  }

  return `${parsed.origin}${path}`
}

function looksLikeFileSegment(segment: string): boolean {
  if (!segment || segment.startsWith('.')) return false
  // Require a letter-led extension so `v1.2` (numeric suffix) is kept as a dir.
  return /\.[a-zA-Z][a-zA-Z0-9]{0,7}$/.test(segment)
}

/**
 * Build a Typograph website share link:
 * `origin/base/?url=<encoded>&integrity=...&node=...&block=...&theme=...&cvd=...&embed=1`.
 * Encodes via URLSearchParams (encodeURIComponent-equivalent for query values).
 */
export function buildShareLink(options: BuildShareLinkOptions): string {
  const documentUrl = parseAllowedRemoteDocumentUrl(options.documentUrl).toString()
  const siteBase = resolveShareSiteBase(options.siteOrigin)

  const params = new URLSearchParams()
  params.set('url', documentUrl)

  const integrity = options.integrity?.trim()
  if (integrity) {
    params.set('integrity', integrity)
  }

  const node = options.node?.trim()
  if (node) {
    params.set('node', node)
  }

  const block = options.block?.trim()
  if (block) {
    if (!parseBlockSelector(block)) {
      throw new Error(
        'Invalid block selector. Use mermaid:N, typograph-chart:N, or Lstart (1-based line).'
      )
    }
    params.set('block', block)
  }

  if (options.theme === 'light' || options.theme === 'dark') {
    params.set('theme', options.theme)
  }

  if (options.cvd === 'default' || options.cvd === 'red-green' || options.cvd === 'blue-yellow') {
    params.set('cvd', options.cvd)
  }

  if (options.embed) {
    params.set('embed', '1')
  }

  return `${siteBase}?${params.toString()}`
}

export function readShareQueryParams(
  search: string | URLSearchParams | null | undefined
): ShareQueryParams {
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(typeof search === 'string' ? search : '')

  const block = params.get('block')
  const rawUrl = params.get('url')
  const trimmedUrl = rawUrl?.trim() ?? null
  return {
    url: trimmedUrl && trimmedUrl.length > 0 ? trimmedUrl : null,
    integrity: params.get('integrity'),
    node: params.get('node'),
    block,
    parsedBlock: parseBlockSelector(block),
    theme: parseThemeParam(params.get('theme')),
    cvd: parseCvdParam(params.get('cvd')),
    embed: parseEmbedParam(params.get('embed')),
  }
}
