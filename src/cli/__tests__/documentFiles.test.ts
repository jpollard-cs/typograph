import { mkdtemp, readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import {
  DocumentFileError,
  readDocumentJson,
  writeDocumentFileAtomic,
  writeNewDocumentFile,
} from '../documentFiles'

describe('document file safety', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'typograph-document-files-'))
  })

  it('rejects invalid UTF-8 and prototype-shaped keys', async () => {
    const invalidUtf8 = path.join(directory, 'invalid-utf8.json')
    await writeFile(invalidUtf8, Buffer.from([0xc3, 0x28]))
    await expect(readDocumentJson(invalidUtf8)).rejects.toThrow(/not valid UTF-8/)

    const unsafe = path.join(directory, 'unsafe.json')
    await writeFile(unsafe, '{"constructor":{"prototype":{"polluted":true}}}')
    await expect(readDocumentJson(unsafe)).rejects.toMatchObject({
      code: 'unsafe-json',
    })
  })

  it('creates files exclusively and refuses an overwrite', async () => {
    const filePath = path.join(directory, 'new.typograph.json')
    await writeNewDocumentFile(filePath, '{}\n')
    await expect(writeNewDocumentFile(filePath, '{"changed":true}\n')).rejects.toBeInstanceOf(
      DocumentFileError
    )
    await expect(readFile(filePath, 'utf8')).resolves.toBe('{}\n')
    await expect(readdir(directory)).resolves.toEqual(['new.typograph.json'])
  })

  it('atomically replaces regular files but not symbolic links', async () => {
    const filePath = path.join(directory, 'document.json')
    await writeFile(filePath, '{}\n')
    await writeDocumentFileAtomic(filePath, '{"ok":true}\n')
    await expect(readFile(filePath, 'utf8')).resolves.toBe('{"ok":true}\n')

    if (process.platform !== 'win32') {
      const linkPath = path.join(directory, 'link.json')
      await symlink(filePath, linkPath)
      await expect(writeDocumentFileAtomic(linkPath, '{}\n')).rejects.toMatchObject({
        code: 'unsupported-file',
      })
      await expect(readFile(filePath, 'utf8')).resolves.toBe('{"ok":true}\n')
    }
  })
})
