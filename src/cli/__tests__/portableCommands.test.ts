import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { createDocument, serializeDocument } from '../../core/document'
import { createCliProgram } from '../program'

import type { CliIO } from '../io'

interface CapturedIO extends CliIO {
  errors: string[]
  exitCodes: number[]
  outputs: string[]
}

const temporaryDirectories: string[] = []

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

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-portable-commands-'))
  temporaryDirectories.push(directory)
  return directory
}

async function createTemplate(directory: string): Promise<void> {
  const template = [
    '<meta name="runtime" content="__TYPOGRAPH_RUNTIME_VERSION__">',
    '<meta name="schema" content="__TYPOGRAPH_SCHEMA_VERSION__">',
    '<meta name="digest" content="__TYPOGRAPH_SOURCE_SHA256__">',
    '<script type="application/json">__TYPOGRAPH_DOCUMENT_JSON__</script>',
  ].join('\n')
  const bytes = Buffer.from(template)
  await writeFile(path.join(directory, 'viewer-template.html'), bytes)
  await writeFile(
    path.join(directory, 'template-manifest.json'),
    JSON.stringify({
      schemaVersion: 1,
      template: {
        bytes: bytes.byteLength,
        file: 'viewer-template.html',
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
    })
  )
}

async function run(directory: string, ejectDirectory: string, args: string[]): Promise<CapturedIO> {
  const io = capturedIO()
  const program = createCliProgram({
    cwd: () => directory,
    ejectDirectory,
    io,
    runtimeVersion: '0.2.0',
  })
  await program.parseAsync(['node', 'typograph', ...args])
  return io
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('portable CLI commands', () => {
  it('describes strict portable mode as a bundled-document reference check', () => {
    const program = createCliProgram({ io: capturedIO(), runtimeVersion: '0.2.0' })
    const ejectCommand = program.commands.find((command) => command.name() === 'eject')

    const help = ejectCommand?.helpInformation()
    expect(help).toContain('Require no URL-like external references')
    expect(help).toContain('bundled')
  })

  it('bundles and ejects to create-only default outputs', async () => {
    const directory = await temporaryDirectory()
    const templateDirectory = await temporaryDirectory()
    await createTemplate(templateDirectory)
    await writeFile(
      path.join(directory, 'architecture.typograph.json'),
      serializeDocument(createDocument({ createdWith: '0.1.0', title: 'Architecture' }))
    )

    const bundle = await run(directory, templateDirectory, [
      'bundle',
      'architecture.typograph.json',
    ])
    expect(bundle.exitCodes).toEqual([])
    expect(bundle.outputs[0]).toContain('architecture.bundled.typograph.json')
    const bundled = JSON.parse(
      await readFile(path.join(directory, 'architecture.bundled.typograph.json'), 'utf8')
    )
    expect(bundled.extensions['@typograph/type-system']).toMatchObject({ bundled: true })
    expect(bundled.createdWith).toBe('0.2.0')

    const eject = await run(directory, templateDirectory, ['eject', 'architecture.typograph.json'])
    expect(eject.exitCodes).toEqual([])
    const htmlPath = path.join(directory, 'architecture.html')
    const html = await readFile(htmlPath, 'utf8')
    expect(html).not.toContain('__TYPOGRAPH_')
    expect(html).toContain('<meta name="runtime" content="0.2.0">')

    const second = await run(directory, templateDirectory, ['eject', 'architecture.typograph.json'])
    expect(second.exitCodes).toEqual([1])
    expect(second.errors[0]).toContain('already exists')
    expect(await readFile(htmlPath, 'utf8')).toBe(html)
  })

  it('fails strict eject before creating output when any external reference exists', async () => {
    const directory = await temporaryDirectory()
    const templateDirectory = await temporaryDirectory()
    await createTemplate(templateDirectory)
    const document = {
      ...createDocument({ createdWith: '0.1.0' }),
      metadata: { source: 'https://example.test/diagram' },
    }
    await writeFile(path.join(directory, 'remote.json'), serializeDocument(document))

    const result = await run(directory, templateDirectory, [
      'eject',
      'remote.json',
      '--strict-portable',
    ])

    expect(result.exitCodes).toEqual([1])
    expect(result.errors[0]).toContain('rejected URL-like external references')
    expect(result.errors[0]).toContain('$.metadata.source')
    expect(result.errors[0]).toContain('eject without --strict-portable')
    await expect(readFile(path.join(directory, 'remote.html'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    })
  })
})
