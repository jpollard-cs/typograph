import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { isContainedPath } from './pathSecurity'

const MAX_RUNTIME_ASSETS = 256
const MAX_RUNTIME_ASSET_BYTES = 64 * 1024 * 1024

interface RuntimeAssetManifest {
  schemaVersion: 1
  files: Record<string, { bytes: number; sha256: string }>
}

export interface RuntimeAsset {
  readonly body: Buffer
  readonly contentType: string
}

export function packagedRuntimeDirectory(): string {
  return fileURLToPath(new URL('../runtime/', import.meta.url))
}

function sha256(value: Uint8Array): string {
  return createHash('sha256').update(value).digest('hex')
}

function contentTypeFor(fileName: string): string {
  switch (path.extname(fileName).toLowerCase()) {
    case '.css':
      return 'text/css; charset=utf-8'
    case '.html':
      return 'text/html; charset=utf-8'
    case '.js':
      return 'text/javascript; charset=utf-8'
    case '.json':
      return 'application/json; charset=utf-8'
    case '.png':
      return 'image/png'
    case '.svg':
      return 'image/svg+xml'
    case '.wasm':
      return 'application/wasm'
    case '.woff2':
      return 'font/woff2'
    default:
      return 'application/octet-stream'
  }
}

function isSafeManifestPath(fileName: string): boolean {
  if (!fileName || fileName.startsWith('/') || fileName.includes('\\')) return false
  const segments = fileName.split('/')
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

export async function loadVerifiedRuntimeAssets(
  runtimeDirectory: string
): Promise<Map<string, RuntimeAsset>> {
  const root = await realpath(path.resolve(runtimeDirectory))
  const manifestPath = path.join(root, 'asset-manifest.json')
  const manifestBytes = await readFile(manifestPath)
  if (manifestBytes.byteLength > 1024 * 1024) {
    throw new Error('CLI runtime asset manifest exceeds 1 MiB')
  }

  const parsed = JSON.parse(manifestBytes.toString('utf8')) as Partial<RuntimeAssetManifest>
  if (parsed.schemaVersion !== 1 || !parsed.files || typeof parsed.files !== 'object') {
    throw new Error('CLI runtime asset manifest is invalid')
  }

  const entries = Object.entries(parsed.files)
  if (entries.length === 0 || entries.length > MAX_RUNTIME_ASSETS) {
    throw new Error(`CLI runtime asset manifest must contain 1-${MAX_RUNTIME_ASSETS} files`)
  }

  const assets = new Map<string, RuntimeAsset>()
  let totalBytes = 0
  for (const [fileName, metadata] of entries) {
    if (
      !isSafeManifestPath(fileName) ||
      !metadata ||
      !Number.isSafeInteger(metadata.bytes) ||
      metadata.bytes < 0 ||
      !/^[a-f0-9]{64}$/.test(metadata.sha256)
    ) {
      throw new Error(`CLI runtime asset manifest entry '${fileName}' is invalid`)
    }

    const candidate = path.resolve(root, ...fileName.split('/'))
    if (!isContainedPath(root, candidate)) {
      throw new Error(`CLI runtime asset '${fileName}' escapes its package directory`)
    }
    const stats = await lstat(candidate)
    if (!stats.isFile() || stats.isSymbolicLink()) {
      throw new Error(`CLI runtime asset '${fileName}' is not a regular file`)
    }
    if (stats.size !== metadata.bytes || totalBytes + stats.size > MAX_RUNTIME_ASSET_BYTES) {
      throw new Error(`CLI runtime asset '${fileName}' failed its integrity check`)
    }
    const canonicalPath = await realpath(candidate)
    if (!isContainedPath(root, canonicalPath)) {
      throw new Error(`CLI runtime asset '${fileName}' escapes its package directory`)
    }

    const body = await readFile(canonicalPath)
    totalBytes += body.byteLength
    if (body.byteLength !== metadata.bytes || sha256(body) !== metadata.sha256) {
      throw new Error(`CLI runtime asset '${fileName}' failed its integrity check`)
    }
    assets.set(`/${fileName}`, { body, contentType: contentTypeFor(fileName) })
  }

  return assets
}
