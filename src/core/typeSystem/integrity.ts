/**
 * Browser-safe SHA-256 integrity digests for type-pack bytes.
 * Matches CLI `sha256Integrity` format: `sha256-<base64>=`.
 */

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i] ?? 0)
    }
    return btoa(binary)
  }

  // Node / Vitest without DOM btoa
  return Buffer.from(bytes).toString('base64')
}

export async function sha256IntegrityBytes(content: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error('Web Crypto SubtleCrypto is required to compute type-pack integrity')
  }

  const copy = new Uint8Array(content.byteLength)
  copy.set(content)
  const digest = await subtle.digest('SHA-256', copy)
  return `sha256-${bytesToBase64(new Uint8Array(digest))}`
}
