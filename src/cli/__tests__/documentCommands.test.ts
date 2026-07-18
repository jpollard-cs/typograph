import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { createCliProgram } from '../program'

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

describe('document commands', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'typograph-document-commands-'))
  })

  it('creates, validates, and checks canonical documents', async () => {
    expect(
      (await run(directory, ['new', 'diagram.typograph.json', '--title', 'System'])).exitCodes
    ).toEqual([])
    const raw = JSON.parse(await readFile(path.join(directory, 'diagram.typograph.json'), 'utf8'))
    expect(raw).toMatchObject({
      createdWith: '0.1.0',
      kind: 'typograph.document',
      schemaVersion: '2.0.0',
      title: 'System',
    })
    expect((await run(directory, ['validate', 'diagram.typograph.json'])).exitCodes).toEqual([])
    expect(
      (await run(directory, ['format', 'diagram.typograph.json', '--check'])).exitCodes
    ).toEqual([])
  })

  it('detects formatting drift and fixes it atomically', async () => {
    await run(directory, ['new', 'diagram.json'])
    const filePath = path.join(directory, 'diagram.json')
    const raw = JSON.parse(await readFile(filePath, 'utf8'))
    await writeFile(filePath, JSON.stringify(raw))

    expect((await run(directory, ['format', 'diagram.json', '--check'])).exitCodes).toEqual([1])
    expect((await run(directory, ['format', 'diagram.json', '--write'])).exitCodes).toEqual([])
    expect((await readFile(filePath, 'utf8')).endsWith('\n')).toBe(true)
  })

  it('emits structured validation failures for automation', async () => {
    await writeFile(path.join(directory, 'invalid.json'), '{"kind":"nope"}\n')
    const result = await run(directory, ['validate', 'invalid.json', '--json'])
    expect(result.errors).toEqual([])
    expect(result.exitCodes).toEqual([1])
    expect(JSON.parse(result.outputs[0])).toMatchObject({
      error: { code: 'unsupported-document' },
      valid: false,
    })
  })

  it('requires explicit acknowledgement before dropping legacy history', async () => {
    const filePath = path.join(directory, 'legacy.json')
    await writeFile(
      filePath,
      JSON.stringify({
        kind: 'orchestrator.graph',
        version: '1.0.0',
        title: 'Legacy',
        theme: 'neutral',
        snapshot: { nodes: [], edges: [] },
        events: [{ id: 'one', ts: 1, actor: 'user', op: 'set_title', payload: {} }],
      })
    )
    const before = await readFile(filePath, 'utf8')

    expect((await run(directory, ['migrate', 'legacy.json', '--write'])).exitCodes).toEqual([1])
    expect(await readFile(filePath, 'utf8')).toBe(before)
    expect(
      (await run(directory, ['migrate', 'legacy.json', '--write', '--discard-history'])).exitCodes
    ).toEqual([])
    expect(JSON.parse(await readFile(filePath, 'utf8')).kind).toBe('typograph.document')
  })
})
