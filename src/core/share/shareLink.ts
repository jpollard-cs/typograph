import { parseAllowedRemoteDocumentUrl } from './allowedHosts'

export interface BuildShareLinkOptions {
  /** Site origin, e.g. `https://typograph.dev` or `http://localhost:5173`. */
  siteOrigin: string
  /** Public raw document URL (must pass the remote allowlist). */
  documentUrl: string
  /** Optional SRI digest, e.g. `sha256-<base64>`. */
  integrity?: string
}

/**
 * Build a Typograph website share link: `origin/?url=<encoded>&integrity=...`.
 * Encodes via URLSearchParams (encodeURIComponent-equivalent for query values).
 */
export function buildShareLink(options: BuildShareLinkOptions): string {
  const documentUrl = parseAllowedRemoteDocumentUrl(options.documentUrl).toString()

  let origin: string
  try {
    origin = new URL(options.siteOrigin).origin
  } catch {
    throw new Error('Invalid site origin for share link.')
  }

  const params = new URLSearchParams()
  params.set('url', documentUrl)
  const integrity = options.integrity?.trim()
  if (integrity) {
    params.set('integrity', integrity)
  }

  return `${origin}/?${params.toString()}`
}

export function readShareQueryParams(search: string | URLSearchParams | null | undefined): {
  url: string | null
  integrity: string | null
} {
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(typeof search === 'string' ? search : '')
  return {
    url: params.get('url'),
    integrity: params.get('integrity'),
  }
}
