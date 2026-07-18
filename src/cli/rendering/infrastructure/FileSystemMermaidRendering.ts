import { lstat, open, unlink } from 'node:fs/promises'
import path from 'node:path'
import { TextDecoder } from 'node:util'

import { failure, success } from '../../shared/application/result'

import type { MermaidPngRepository, MermaidSourceReader } from '../application/ports'

const MAX_MERMAID_SOURCE_BYTES = 1024 * 1024

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

export class FileSystemMermaidSourceReader implements MermaidSourceReader {
  async read(request: { filePath: string }) {
    const filePath = path.resolve(request.filePath)
    let handle
    try {
      handle = await open(filePath, 'r')
      const stats = await handle.stat()
      if (!stats.isFile()) {
        return failure({
          code: 'source-not-readable' as const,
          filePath,
          message: `Mermaid source '${filePath}' is not a regular file.`,
        })
      }
      if (stats.size > MAX_MERMAID_SOURCE_BYTES) {
        return failure({
          code: 'source-too-large' as const,
          filePath,
          message: `Mermaid source '${filePath}' exceeds ${MAX_MERMAID_SOURCE_BYTES} bytes.`,
        })
      }
      if (stats.size === 0) {
        return failure({
          code: 'source-empty' as const,
          filePath,
          message: `Mermaid source '${filePath}' is empty.`,
        })
      }

      const buffer = Buffer.alloc(stats.size + 1)
      let offset = 0
      while (offset < buffer.byteLength) {
        const { bytesRead } = await handle.read(buffer, offset, buffer.byteLength - offset, offset)
        if (bytesRead === 0) break
        offset += bytesRead
      }
      if (offset !== stats.size) {
        return failure({
          code: 'source-not-readable' as const,
          filePath,
          message: `Mermaid source '${filePath}' changed while it was being read.`,
        })
      }

      let text: string
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset))
      } catch {
        return failure({
          code: 'source-invalid-utf8' as const,
          filePath,
          message: `Mermaid source '${filePath}' is not valid UTF-8.`,
        })
      }
      if (!text.trim()) {
        return failure({
          code: 'source-empty' as const,
          filePath,
          message: `Mermaid source '${filePath}' contains no diagram.`,
        })
      }

      return success({ filePath, text })
    } catch (error) {
      const notFound = isNodeError(error) && error.code === 'ENOENT'
      return failure({
        code: notFound ? ('source-not-found' as const) : ('source-not-readable' as const),
        filePath,
        message: notFound
          ? `Mermaid source '${filePath}' does not exist.`
          : `Unable to read Mermaid source '${filePath}': ${
              error instanceof Error ? error.message : String(error)
            }`,
      })
    } finally {
      await handle?.close().catch(() => undefined)
    }
  }
}

export class FileSystemMermaidPngRepository implements MermaidPngRepository {
  async checkCanCreate(request: { filePath: string }) {
    const filePath = path.resolve(request.filePath)
    try {
      await lstat(filePath)
      return failure({
        code: 'output-exists' as const,
        filePath,
        message: `PNG output '${filePath}' already exists; rendering never overwrites an image.`,
      })
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return success({ filePath })
      return failure({
        code: 'output-not-writable' as const,
        filePath,
        message: `Unable to inspect PNG output '${filePath}': ${
          error instanceof Error ? error.message : String(error)
        }`,
      })
    }
  }

  async create(request: { bytes: Uint8Array; filePath: string }) {
    const filePath = path.resolve(request.filePath)
    let handle
    let completed = false
    try {
      handle = await open(filePath, 'wx', 0o644)
      await handle.writeFile(request.bytes)
      await handle.sync()
      completed = true
      return success({ filePath })
    } catch (error) {
      const exists = isNodeError(error) && error.code === 'EEXIST'
      return failure({
        code: exists ? ('output-exists' as const) : ('output-not-writable' as const),
        filePath,
        message: exists
          ? `PNG output '${filePath}' already exists; rendering never overwrites an image.`
          : `Unable to create PNG output '${filePath}': ${
              error instanceof Error ? error.message : String(error)
            }`,
      })
    } finally {
      await handle?.close().catch(() => undefined)
      if (handle && !completed) await unlink(filePath).catch(() => undefined)
    }
  }
}
