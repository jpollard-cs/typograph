/**
 * Capped recursive scan of a granted folder for Typograph artifacts.
 * File System Access handles are adapted to FolderEntry; unit tests use fakes.
 */

export const FOLDER_SCAN_MAX_DEPTH = 6
export const FOLDER_SCAN_MAX_FILES = 500

export interface FolderFileEntry {
  kind: 'file'
  name: string
  getFile: () => Promise<File>
}

export interface FolderDirectoryEntry {
  kind: 'directory'
  name: string
  entries: () => AsyncIterableIterator<FolderEntry>
}

export type FolderEntry = FolderFileEntry | FolderDirectoryEntry

export interface ScannedFolderFile {
  relativePath: string
  getFile: () => Promise<File>
}

export interface ScannedTypographFolder {
  documents: ScannedFolderFile[]
  packs: ScannedFolderFile[]
  config?: ScannedFolderFile
  lock?: ScannedFolderFile
  truncated: boolean
}

function isTypePackPath(name: string): boolean {
  return name.toLowerCase().endsWith('.typograph-types.json')
}

function isDocumentPath(name: string): boolean {
  const lower = name.toLowerCase()
  if (isTypePackPath(lower)) return false
  return lower.endsWith('.typograph.json')
}

export async function scanTypographFolderTree(
  root: FolderDirectoryEntry,
  options: { maxDepth?: number; maxFiles?: number } = {}
): Promise<ScannedTypographFolder> {
  const maxDepth = options.maxDepth ?? FOLDER_SCAN_MAX_DEPTH
  const maxFiles = options.maxFiles ?? FOLDER_SCAN_MAX_FILES

  const documents: ScannedFolderFile[] = []
  const packs: ScannedFolderFile[] = []
  let config: ScannedFolderFile | undefined
  let lock: ScannedFolderFile | undefined
  let filesSeen = 0
  let truncated = false

  async function walk(
    directory: FolderDirectoryEntry,
    prefix: string,
    depth: number
  ): Promise<void> {
    if (truncated || depth > maxDepth) {
      if (depth > maxDepth) truncated = true
      return
    }

    for await (const entry of directory.entries()) {
      if (truncated) return

      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name

      if (entry.kind === 'directory') {
        await walk(entry, relativePath, depth + 1)
        continue
      }

      filesSeen += 1
      if (filesSeen > maxFiles) {
        truncated = true
        return
      }

      const lower = entry.name.toLowerCase()
      const scanned: ScannedFolderFile = {
        relativePath,
        getFile: () => entry.getFile(),
      }

      if (lower === 'typograph.config.json' && !config) {
        config = scanned
        continue
      }
      if (lower === 'typograph.lock.json' && !lock) {
        lock = scanned
        continue
      }
      if (isTypePackPath(entry.name)) {
        packs.push(scanned)
        continue
      }
      if (isDocumentPath(entry.name)) {
        documents.push(scanned)
      }
    }
  }

  await walk(root, '', 0)

  documents.sort((left, right) => left.relativePath.localeCompare(right.relativePath))
  packs.sort((left, right) => left.relativePath.localeCompare(right.relativePath))

  return { documents, packs, config, lock, truncated }
}

export function directoryHandleToFolderEntry(
  handle: FileSystemDirectoryHandle
): FolderDirectoryEntry {
  return {
    kind: 'directory',
    name: handle.name,
    async *entries(): AsyncIterableIterator<FolderEntry> {
      for await (const [name, child] of handle.entries()) {
        if (child.kind === 'file') {
          const fileHandle = child as FileSystemFileHandle
          yield {
            kind: 'file',
            name,
            getFile: () => fileHandle.getFile(),
          }
        } else {
          yield directoryHandleToFolderEntry(child as FileSystemDirectoryHandle)
        }
      }
    },
  }
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}
