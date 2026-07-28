import { RemoteDocumentError } from './errors'

const SHA256_SRI = /^sha256-([A-Za-z0-9+/=]+)$/

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/**
 * Verify optional Subresource Integrity (`sha256-<base64>`) against fetched bytes.
 * No-op when integrity is null/empty.
 */
export async function verifyDocumentIntegrity(
  bytes: Uint8Array,
  integrity: string | null | undefined
): Promise<void> {
  const value = integrity?.trim()
  if (!value) return

  const match = SHA256_SRI.exec(value)
  if (!match) {
    throw new RemoteDocumentError(
      'integrity-mismatch',
      'Integrity must use the form sha256-<base64>.'
    )
  }

  const digest = await crypto.subtle.digest(
    'SHA-256',
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  )
  const actual = bytesToBase64(new Uint8Array(digest))
  const expected = match[1]
  if (actual !== expected) {
    throw new RemoteDocumentError(
      'integrity-mismatch',
      'Document integrity check failed (sha256 mismatch).'
    )
  }
}
