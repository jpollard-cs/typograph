import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { serializeDocument } from '../../core/document'
import {
  editedDocument,
  fixtureDocument,
  fixtureNode,
} from '../../modules/documentMerge/__tests__/documentFixtures'
import { createCliProgram } from '../program'

import type { TTypographDocument } from '../../core/document'
import type { CliIO } from '../io'

interface CapturedIO extends CliIO {
  errors: string[]
  exitCodes: number[]
  outputs: string[]
}

function capturedIO(): CapturedIO {
  const io: CapturedIO = {
    errors: [],
    exitCodes: [],
    outputs: [],
    error: (message) => io.errors.push(message),
    output: (message) => io.outputs.push(message),
    setExitCode: (code) => io.exitCodes.push(code),
  }
  return io
}

async function run(directory: string, args: string[]): Promise<CapturedIO> {
  const io = capturedIO()
  const program = createCliProgram({ cwd: () => directory, io, runtimeVersion: '0.1.0' })
  await program.parseAsync(['node', 'typograph', ...args])
  return io
}

async function writeDocument(
  directory: string,
  filename: string,
  document: TTypographDocument
): Promise<void> {
  await writeFile(path.join(directory, filename), serializeDocument(document), 'utf8')
}

describe('document comparison commands', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'typograph-document-comparison-'))
  })

  it('diffs by semantic identity and supports conventional check exit codes', async () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes[1].label = 'Queue'
    })
    await writeDocument(directory, 'before.json', before)
    await writeDocument(directory, 'after.json', after)

    const json = await run(directory, ['diff', 'before.json', 'after.json', '--json'])
    expect(json.exitCodes).toEqual([])
    expect(JSON.parse(json.outputs[0])).toMatchObject({
      changes: [{ kind: 'changed', path: '/snapshot/nodes/b/label' }],
      status: 'different',
    })

    const check = await run(directory, ['diff', 'before.json', 'after.json', '--check'])
    expect(check.exitCodes).toEqual([1])
    expect(check.outputs).toContain('1 semantic change')
  })

  it('treats identity-collection reordering as an identical diff', async () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes.reverse()
      document.snapshot.edges.reverse()
    })
    await writeDocument(directory, 'before.json', before)
    await writeDocument(directory, 'after.json', after)

    const result = await run(directory, ['diff', 'before.json', 'after.json', '--check'])
    expect(result.exitCodes).toEqual([])
    expect(result.outputs).toEqual(['Documents are semantically identical'])
  })

  it('creates an automatic merge once and refuses to replace it', async () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'API'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description = 'Public interface'
    })
    await writeDocument(directory, 'base.json', base)
    await writeDocument(directory, 'ours.json', ours)
    await writeDocument(directory, 'theirs.json', theirs)

    const args = [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'ours.json',
      '--theirs',
      'theirs.json',
      '--output',
      'merged.json',
    ]
    expect((await run(directory, args)).exitCodes).toEqual([])
    const merged = JSON.parse(await readFile(path.join(directory, 'merged.json'), 'utf8'))
    expect(merged.snapshot.nodes[0]).toMatchObject({
      data: { description: 'Public interface' },
      label: 'API',
    })

    const second = await run(directory, args)
    expect(second.exitCodes).toEqual([2])
    expect(second.errors.join('\n')).toContain('already exists')
  })

  it('combines separate Markdown edits through the merge command', async () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.snapshot.nodes[0].data.description =
        '# API\n\nHandles incoming requests.\n\nStatus: draft\n'
    })
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description =
        '# Public API\n\nHandles incoming requests.\n\nStatus: draft\n'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description =
        '# API\n\nHandles incoming requests.\n\nStatus: approved\n'
    })
    await writeDocument(directory, 'base.json', base)
    await writeDocument(directory, 'ours.json', ours)
    await writeDocument(directory, 'theirs.json', theirs)

    const result = await run(directory, [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'ours.json',
      '--theirs',
      'theirs.json',
      '--output',
      'merged.json',
    ])

    expect(result.exitCodes).toEqual([])
    const merged = JSON.parse(await readFile(path.join(directory, 'merged.json'), 'utf8'))
    expect(merged.snapshot.nodes[0].data.description).toBe(
      '# Public API\n\nHandles incoming requests.\n\nStatus: approved\n'
    )
  })

  it('writes a digest-bound review report but never a conflicted document', async () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'Our API'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'Their API'
    })
    await writeDocument(directory, 'base.json', base)
    await writeDocument(directory, 'ours.json', ours)
    await writeDocument(directory, 'theirs.json', theirs)

    const mergeArgs = [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'ours.json',
      '--theirs',
      'theirs.json',
      '--output',
      'merged.json',
      '--report',
      'review.json',
    ]
    const result = await run(directory, mergeArgs)

    expect(result.exitCodes).toEqual([1])
    await expect(access(path.join(directory, 'merged.json'))).rejects.toThrow()
    const report = JSON.parse(await readFile(path.join(directory, 'review.json'), 'utf8'))
    expect(report).toMatchObject({
      createdWith: '0.1.0',
      kind: 'typograph.merge-report',
      result: {
        conflicts: [{ kind: 'value', path: '/snapshot/nodes/a/label' }],
        status: 'needs-review',
      },
      schemaVersion: '1.0.0',
    })
    expect(report.result.candidate.snapshot.nodes[0].label).toBe('Our API')
    expect(report.inputs.base.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(report.inputs.ours.filePath).toBe(path.join(directory, 'ours.json'))

    const check = await run(directory, [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'ours.json',
      '--theirs',
      'theirs.json',
      '--check',
      '--report',
      'review-copy.json',
    ])
    expect(check.exitCodes).toEqual([1])
    await expect(readFile(path.join(directory, 'review-copy.json'), 'utf8')).resolves.toBe(
      await readFile(path.join(directory, 'review.json'), 'utf8')
    )

    const existingReport = await readFile(path.join(directory, 'review.json'), 'utf8')
    expect((await run(directory, mergeArgs)).exitCodes).toEqual([2])
    await expect(readFile(path.join(directory, 'review.json'), 'utf8')).resolves.toBe(
      existingReport
    )
    await expect(access(path.join(directory, 'merged.json'))).rejects.toThrow()
  })

  it('checks an automatic merge without creating an output', async () => {
    const base = fixtureDocument()
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('new'))
    })
    await writeDocument(directory, 'base.json', base)
    await writeDocument(directory, 'ours.json', base)
    await writeDocument(directory, 'theirs.json', theirs)

    const result = await run(directory, [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'ours.json',
      '--theirs',
      'theirs.json',
      '--check',
    ])
    expect(result.exitCodes).toEqual([])
    expect(result.outputs).toEqual(['Merge can be completed automatically'])
  })

  it('rejects aggregate-invalid inputs without creating artifacts', async () => {
    const base = fixtureDocument()
    const invalid = editedDocument(base, (document) => {
      document.snapshot.edges[0].target = 'missing'
    })
    await writeDocument(directory, 'base.json', base)
    await writeDocument(directory, 'invalid.json', invalid)

    const result = await run(directory, [
      'merge',
      '--base',
      'base.json',
      '--ours',
      'invalid.json',
      '--theirs',
      'base.json',
      '--output',
      'merged.json',
      '--json',
    ])
    expect(result.exitCodes).toEqual([2])
    expect(JSON.parse(result.outputs[0])).toMatchObject({
      errors: [{ code: 'invalid-aggregate', input: 'ours' }],
      status: 'rejected',
    })
    await expect(access(path.join(directory, 'merged.json'))).rejects.toThrow()
  })
})
