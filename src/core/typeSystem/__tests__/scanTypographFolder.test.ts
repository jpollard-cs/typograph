import { describe, expect, it } from 'vitest'

import {
  FOLDER_SCAN_MAX_FILES,
  scanTypographFolderTree,
  type FolderDirectoryEntry,
  type FolderEntry,
  type FolderFileEntry,
} from '../scanTypographFolder'

function fileEntry(name: string): FolderFileEntry {
  return {
    kind: 'file',
    name,
    getFile: async () => new File(['{}'], name),
  }
}

function dirEntry(name: string, children: FolderEntry[]): FolderDirectoryEntry {
  return {
    kind: 'directory',
    name,
    async *entries() {
      for (const child of children) yield child
    },
  }
}

describe('scanTypographFolderTree', () => {
  it('collects documents and packs under depth limits', async () => {
    const root = dirEntry('project', [
      fileEntry('readme.md'),
      fileEntry('typograph.config.json'),
      fileEntry('typograph.lock.json'),
      fileEntry('architecture.typograph.json'),
      dirEntry('types', [fileEntry('platform.typograph-types.json')]),
      dirEntry('nested', [dirEntry('deeper', [fileEntry('other.typograph.json')])]),
    ])

    const scanned = await scanTypographFolderTree(root)
    expect(scanned.truncated).toBe(false)
    expect(scanned.config?.relativePath).toBe('typograph.config.json')
    expect(scanned.lock?.relativePath).toBe('typograph.lock.json')
    expect(scanned.documents.map((entry) => entry.relativePath)).toEqual([
      'architecture.typograph.json',
      'nested/deeper/other.typograph.json',
    ])
    expect(scanned.packs.map((entry) => entry.relativePath)).toEqual([
      'types/platform.typograph-types.json',
    ])
  })

  it('marks truncated when the file cap is exceeded', async () => {
    const children = Array.from({ length: FOLDER_SCAN_MAX_FILES + 5 }, (_, index) =>
      fileEntry(`file-${index}.txt`)
    )
    const root = dirEntry('big', children)
    const scanned = await scanTypographFolderTree(root, { maxFiles: FOLDER_SCAN_MAX_FILES })
    expect(scanned.truncated).toBe(true)
  })
})
