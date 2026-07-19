import { randomBytes } from 'node:crypto'
import { link, lstat, open, rename, unlink } from 'node:fs/promises'
import * as path from 'node:path'
import { TextDecoder } from 'node:util'

export const MAX_DOCUMENT_FILE_BYTES = 32 * 1024 * 1024
export const MAX_DOCUMENT_JSON_DEPTH = 128
export const MAX_DOCUMENT_JSON_VALUES = 1_000_000

export type DocumentFileErrorCode =
  'file-exists' | 'file-too-large' | 'invalid-json' | 'unsafe-json' | 'unsupported-file'

export class DocumentFileError extends Error {
  readonly code: DocumentFileErrorCode
  readonly filePath: string

  constructor(code: DocumentFileErrorCode, filePath: string, message: string) {
    super(message)
    this.name = 'DocumentFileError'
    this.code = code
    this.filePath = filePath
  }
}

export interface LoadedDocumentJson {
  bytes: Uint8Array
  filePath: string
  text: string
  value: unknown
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

function assertJsonSafety(value: unknown, filePath: string): void {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }]
  let values = 0

  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break
    values += 1

    if (values > MAX_DOCUMENT_JSON_VALUES) {
      throw new DocumentFileError(
        'unsafe-json',
        filePath,
        `${filePath} contains more than ${MAX_DOCUMENT_JSON_VALUES} JSON values`
      )
    }
    if (current.depth > MAX_DOCUMENT_JSON_DEPTH) {
      throw new DocumentFileError(
        'unsafe-json',
        filePath,
        `${filePath} exceeds the maximum JSON nesting depth of ${MAX_DOCUMENT_JSON_DEPTH}`
      )
    }

    if (Array.isArray(current.value)) {
      current.value.forEach((item) => pending.push({ value: item, depth: current.depth + 1 }))
      continue
    }
    if (current.value === null || typeof current.value !== 'object') continue

    Object.entries(current.value).forEach(([key, item]) => {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') {
        throw new DocumentFileError(
          'unsafe-json',
          filePath,
          `${filePath} contains the forbidden object key '${key}'`
        )
      }
      pending.push({ value: item, depth: current.depth + 1 })
    })
  }
}

export function parseDocumentJsonBytes(
  bytes: Uint8Array,
  filePath: string
): Pick<LoadedDocumentJson, 'text' | 'value'> {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new DocumentFileError(
      'invalid-json',
      filePath,
      `Document '${filePath}' is not valid UTF-8`
    )
  }

  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch (error) {
    throw new DocumentFileError(
      'invalid-json',
      filePath,
      `Document '${filePath}' is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  assertJsonSafety(value, filePath)
  return { text, value }
}

export async function readDocumentJson(filePath: string): Promise<LoadedDocumentJson> {
  const resolvedPath = path.resolve(filePath)
  const handle = await open(resolvedPath, 'r')
  let bytes: Buffer

  try {
    const fileStats = await handle.stat()
    if (!fileStats.isFile()) {
      throw new DocumentFileError(
        'unsupported-file',
        resolvedPath,
        `Document '${resolvedPath}' is not a regular file`
      )
    }
    if (fileStats.size > MAX_DOCUMENT_FILE_BYTES) {
      throw new DocumentFileError(
        'file-too-large',
        resolvedPath,
        `Document '${resolvedPath}' exceeds ${MAX_DOCUMENT_FILE_BYTES} bytes`
      )
    }

    const buffer = Buffer.alloc(fileStats.size + 1)
    let offset = 0
    while (offset < buffer.byteLength) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.byteLength - offset, offset)
      if (bytesRead === 0) break
      offset += bytesRead
    }
    if (offset !== fileStats.size) {
      throw new DocumentFileError(
        'unsupported-file',
        resolvedPath,
        `Document '${resolvedPath}' changed while it was being read`
      )
    }
    bytes = buffer.subarray(0, offset)
  } finally {
    await handle.close()
  }

  const { text, value } = parseDocumentJsonBytes(bytes, resolvedPath)
  return { bytes, filePath: resolvedPath, text, value }
}

export async function writeNewDocumentFile(filePath: string, content: string): Promise<void> {
  const resolvedPath = path.resolve(filePath)
  const temporaryPath = path.join(
    path.dirname(resolvedPath),
    `.${path.basename(resolvedPath)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`
  )
  let handle
  let ownsTemporaryFile = false
  try {
    handle = await open(temporaryPath, 'wx', 0o644)
    ownsTemporaryFile = true
    await handle.writeFile(content, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    try {
      await link(temporaryPath, resolvedPath)
    } catch (error) {
      if (isNodeError(error) && error.code === 'EEXIST') {
        throw new DocumentFileError(
          'file-exists',
          resolvedPath,
          `Document '${resolvedPath}' already exists`
        )
      }
      throw error
    }
  } finally {
    await handle?.close()
    if (ownsTemporaryFile) await unlink(temporaryPath).catch(() => undefined)
  }
}

export async function writeDocumentFileAtomic(filePath: string, content: string): Promise<void> {
  const resolvedPath = path.resolve(filePath)
  const targetStats = await lstat(resolvedPath)
  if (!targetStats.isFile() || targetStats.isSymbolicLink()) {
    throw new DocumentFileError(
      'unsupported-file',
      resolvedPath,
      `Refusing to replace non-regular document '${resolvedPath}'`
    )
  }

  const temporaryPath = path.join(
    path.dirname(resolvedPath),
    `.${path.basename(resolvedPath)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`
  )
  let handle
  try {
    handle = await open(temporaryPath, 'wx', targetStats.mode)
    await handle.writeFile(content, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    await rename(temporaryPath, resolvedPath)
  } catch (error) {
    await handle?.close().catch(() => undefined)
    await unlink(temporaryPath).catch(() => undefined)
    throw error
  }
}
