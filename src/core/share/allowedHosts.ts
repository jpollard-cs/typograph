import { RemoteDocumentError } from './errors'

/** MVP allowlist: exact hostname match only (no suffixes / subdomains). */
export const ALLOWED_REMOTE_DOCUMENT_HOSTS = Object.freeze([
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
] as const)

export type AllowedRemoteDocumentHost = (typeof ALLOWED_REMOTE_DOCUMENT_HOSTS)[number]

const ALLOWED_HOST_SET = new Set<string>(ALLOWED_REMOTE_DOCUMENT_HOSTS)

export function isAllowedRemoteDocumentHost(hostname: string): boolean {
  return ALLOWED_HOST_SET.has(hostname)
}

/**
 * Parse and validate a user-supplied remote document URL.
 * HTTPS only; exact host allowlist; rejects embedded credentials.
 */
export function parseAllowedRemoteDocumentUrl(raw: string): URL {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new RemoteDocumentError('invalid-url', 'A document URL is required.')
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new RemoteDocumentError('invalid-url', 'Invalid document URL.')
  }

  if (url.protocol !== 'https:') {
    throw new RemoteDocumentError(
      'blocked-protocol',
      'Only HTTPS URLs are allowed for remote documents.'
    )
  }

  if (url.username || url.password) {
    throw new RemoteDocumentError(
      'blocked-credentials',
      'Document URLs must not include username or password credentials.'
    )
  }

  if (!isAllowedRemoteDocumentHost(url.hostname)) {
    throw new RemoteDocumentError(
      'blocked-host',
      `Host '${url.hostname}' is not allowed. Allowed hosts: ${ALLOWED_REMOTE_DOCUMENT_HOSTS.join(', ')}.`
    )
  }

  return url
}

/** Validate a URL that may be a redirect / final response URL. */
export function assertAllowedRemoteDocumentUrl(url: URL, context = 'response'): void {
  if (url.protocol !== 'https:') {
    throw new RemoteDocumentError('redirect-blocked', `Blocked non-HTTPS ${context} URL.`)
  }
  if (url.username || url.password) {
    throw new RemoteDocumentError(
      'redirect-blocked',
      `Blocked ${context} URL with embedded credentials.`
    )
  }
  if (!isAllowedRemoteDocumentHost(url.hostname)) {
    throw new RemoteDocumentError(
      'redirect-blocked',
      `Redirect target host '${url.hostname}' is not allowlisted.`
    )
  }
}
