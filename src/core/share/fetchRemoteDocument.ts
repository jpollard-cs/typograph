import { assertAllowedRemoteDocumentUrl, parseAllowedRemoteDocumentUrl } from './allowedHosts'
import { RemoteDocumentError } from './errors'
import { verifyDocumentIntegrity } from './integrity'
import { loadGraphDocFromJson } from '../document/contract'
import { DocumentParseError, parseDocumentJsonBytes } from '../document/parseDocumentJson'
import { MAX_DOCUMENT_FILE_BYTES } from '../json/jsonSafety'

import type { TGraphDoc } from '../graphSchema'

export interface FetchRemoteDocumentOptions {
  /** Optional SRI digest (`sha256-...`). */
  integrity?: string | null
  /** Injectable fetch for tests. */
  fetchImpl?: typeof fetch
  /** Max body bytes (defaults to core document cap). */
  maxBytes?: number
}

export interface FetchedRemoteDocument {
  doc: TGraphDoc
  finalUrl: string
  bytes: Uint8Array
}

function isBlockedContentType(contentType: string | null): boolean {
  if (!contentType) return false
  const media = contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  return (
    media === 'text/html' ||
    media === 'application/xhtml+xml' ||
    media === 'image/svg+xml' ||
    media.startsWith('text/html')
  )
}

function looksLikeHtml(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 256)
  let text = ''
  for (let i = 0; i < sampleLen; i++) {
    const code = bytes.at(i)
    if (code === undefined) break
    text += String.fromCharCode(code)
  }
  const trimmed = text.trimStart().toLowerCase()
  return trimmed.startsWith('<!doctype html') || trimmed.startsWith('<html')
}

async function readBodyWithByteCap(
  response: Response,
  maxBytes: number,
  label: string
): Promise<Uint8Array> {
  const lengthHeader = response.headers.get('content-length')
  if (lengthHeader) {
    const declared = Number(lengthHeader)
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new RemoteDocumentError(
        'file-too-large',
        `Document '${label}' Content-Length ${declared} exceeds ${maxBytes} bytes.`
      )
    }
  }

  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer())
    if (buffer.byteLength > maxBytes) {
      throw new RemoteDocumentError(
        'file-too-large',
        `Document '${label}' exceeds ${maxBytes} bytes.`
      )
    }
    return buffer
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      total += value.byteLength
      if (total > maxBytes) {
        throw new RemoteDocumentError(
          'file-too-large',
          `Document '${label}' exceeds ${maxBytes} bytes.`
        )
      }
      chunks.push(value)
    }
  } catch (error) {
    try {
      await reader.cancel()
    } catch {
      // ignore cancel errors
    }
    throw error
  }

  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

/**
 * Browser-only fetch of an allowlisted HTTPS document URL.
 * Does not follow redirects off the allowlist (validates final `response.url`).
 * Never fetches type packs or other URLs referenced inside the document.
 */
export async function fetchRemoteDocument(
  rawUrl: string,
  options: FetchRemoteDocumentOptions = {}
): Promise<FetchedRemoteDocument> {
  const requestUrl = parseAllowedRemoteDocumentUrl(rawUrl)
  const maxBytes = options.maxBytes ?? MAX_DOCUMENT_FILE_BYTES
  const fetchImpl = options.fetchImpl ?? fetch

  let response: Response
  try {
    response = await fetchImpl(requestUrl.toString(), {
      method: 'GET',
      // Follow redirects but re-validate the final URL host (GitHub raw often redirects).
      redirect: 'follow',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      mode: 'cors',
    })
  } catch (error) {
    throw new RemoteDocumentError(
      'fetch-failed',
      `Failed to fetch document: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  // Opaque / manual-redirect style responses (status 0) — treat as blocked.
  if (response.type === 'opaqueredirect' || response.status === 0) {
    throw new RemoteDocumentError(
      'redirect-blocked',
      'Redirect could not be validated against the host allowlist.'
    )
  }

  let finalUrl: URL
  try {
    finalUrl = new URL(response.url || requestUrl.toString())
  } catch {
    throw new RemoteDocumentError('redirect-blocked', 'Could not parse final response URL.')
  }
  assertAllowedRemoteDocumentUrl(finalUrl, 'response')

  if (!response.ok) {
    throw new RemoteDocumentError(
      'http-error',
      `Failed to fetch document (HTTP ${response.status}).`
    )
  }

  if (isBlockedContentType(response.headers.get('content-type'))) {
    throw new RemoteDocumentError(
      'invalid-content-type',
      'Remote URL returned HTML (or another non-JSON content type). Expected a raw JSON document.'
    )
  }

  const bytes = await readBodyWithByteCap(response, maxBytes, finalUrl.toString())

  if (looksLikeHtml(bytes)) {
    throw new RemoteDocumentError(
      'invalid-content-type',
      'Remote URL body looks like HTML, not a Typograph JSON document.'
    )
  }

  await verifyDocumentIntegrity(bytes, options.integrity)

  let parsed
  try {
    parsed = parseDocumentJsonBytes(bytes, finalUrl.toString())
  } catch (error) {
    if (error instanceof DocumentParseError) {
      if (error.code === 'file-too-large') {
        throw new RemoteDocumentError('file-too-large', error.message)
      }
      throw new RemoteDocumentError('invalid-json', error.message)
    }
    throw error
  }

  // Intentionally do not hydrate / fetch type packs from document references.
  const doc = loadGraphDocFromJson(parsed.value)
  return { doc, finalUrl: finalUrl.toString(), bytes }
}
