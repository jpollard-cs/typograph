import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  FileSystemMermaidPngRepository,
  FileSystemMermaidSourceReader,
} from '../FileSystemMermaidRendering'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-mermaid-files-'))
  temporaryDirectories.push(directory)
  return directory
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { force: true, recursive: true }))
  )
})

describe('FileSystemMermaidSourceReader', () => {
  it('reads a bounded UTF-8 source file', async () => {
    const directory = await temporaryDirectory()
    const filePath = path.join(directory, 'diagram.mmd')
    await writeFile(filePath, 'flowchart LR\nA --> B\n')

    const outcome = await new FileSystemMermaidSourceReader().read({ filePath })

    expect(outcome).toEqual(
      expect.objectContaining({
        ok: true,
        value: { filePath, text: 'flowchart LR\nA --> B\n' },
      })
    )
  })

  it('returns actionable failures for invalid UTF-8 and blank sources', async () => {
    const directory = await temporaryDirectory()
    const invalidPath = path.join(directory, 'invalid.mmd')
    const blankPath = path.join(directory, 'blank.mmd')
    await writeFile(invalidPath, Buffer.from([0xc3, 0x28]))
    await writeFile(blankPath, ' \n\t')
    const reader = new FileSystemMermaidSourceReader()

    const invalid = await reader.read({ filePath: invalidPath })
    const blank = await reader.read({ filePath: blankPath })

    expect(invalid).toMatchObject({ ok: false, error: { code: 'source-invalid-utf8' } })
    expect(blank).toMatchObject({ ok: false, error: { code: 'source-empty' } })
  })

  it('rejects sources larger than one MiB', async () => {
    const directory = await temporaryDirectory()
    const filePath = path.join(directory, 'large.mmd')
    await writeFile(filePath, Buffer.alloc(1024 * 1024 + 1, 65))

    const outcome = await new FileSystemMermaidSourceReader().read({ filePath })

    expect(outcome).toMatchObject({ ok: false, error: { code: 'source-too-large' } })
  })
})

describe('FileSystemMermaidPngRepository', () => {
  it('creates output once and never overwrites it', async () => {
    const directory = await temporaryDirectory()
    const filePath = path.join(directory, 'diagram.png')
    const repository = new FileSystemMermaidPngRepository()

    const available = await repository.checkCanCreate({ filePath })
    const first = await repository.create({ bytes: Uint8Array.from([1, 2, 3]), filePath })
    const unavailable = await repository.checkCanCreate({ filePath })
    const second = await repository.create({ bytes: Uint8Array.from([9, 9, 9]), filePath })

    expect(available).toEqual({ ok: true, value: { filePath } })
    expect(first).toEqual({ ok: true, value: { filePath } })
    expect(unavailable).toMatchObject({ ok: false, error: { code: 'output-exists', filePath } })
    expect(second).toMatchObject({ ok: false, error: { code: 'output-exists', filePath } })
    expect([...(await readFile(filePath))]).toEqual([1, 2, 3])
  })
})
