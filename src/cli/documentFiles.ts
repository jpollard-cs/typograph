import { randomBytes } from 'node:crypto'
import { link, lstat, open, rename, unlink } from 'node:fs/promises'
import * as path from 'node:path'

import {
  DocumentParseError,
  parseDocumentJsonBytes as parseDocumentJsonBytesCore,
} from '../core/document/parseDocumentJson'
import {
  MAX_DOCUMENT_FILE_BYTES,
  MAX_DOCUMENT_JSON_DEPTH,
  MAX_DOCUMENT_JSON_VALUES,
} from '../core/json/jsonSafety'

export { MAX_DOCUMENT_FILE_BYTES, MAX_DOCUMENT_JSON_DEPTH, MAX_DOCUMENT_JSON_VALUES }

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

function mapDocumentParseError(error: DocumentParseError, filePath: string): DocumentFileError {
  return new DocumentFileError(error.code, filePath, error.message)
}

export function parseDocumentJsonBytes(
  bytes: Uint8Array,
  filePath: string
): Pick<LoadedDocumentJson, 'text' | 'value'> {
  try {
    return parseDocumentJsonBytesCore(bytes, filePath)
  } catch (error) {
    if (error instanceof DocumentParseError) {
      throw mapDocumentParseError(error, filePath)
    }
    throw error
  }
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
