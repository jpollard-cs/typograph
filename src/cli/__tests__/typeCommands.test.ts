import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { Command } from 'commander'
import { afterEach, describe, expect, it } from 'vitest'

import { registerTypeSystemCommands, type TypeCommandIO } from '../typeCommands'
import { sha256Integrity } from '../typeSystemFiles'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-type-cli-'))
  temporaryDirectories.push(directory)
  return directory
}

async function writeJson(filePath: string, value: unknown): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const content = `${JSON.stringify(value, null, 2)}\n`
  await writeFile(filePath, content, 'utf8')
  return sha256Integrity(Buffer.from(content))
}

function typePack() {
  return {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id: '@acme/platform',
    version: '1.0.0',
    types: [{ id: 'service', label: 'Service' }],
  }
}

function commandHarness(): {
  errors: string[]
  exitCodes: number[]
  output: string[]
  program: Command
} {
  const errors: string[] = []
  const exitCodes: number[] = []
  const output: string[] = []
  const io: TypeCommandIO = {
    error: (message) => errors.push(message),
    output: (message) => output.push(message),
    setExitCode: (code) => exitCodes.push(code),
  }
  const program = new Command()
  registerTypeSystemCommands(program, io)
  return { errors, exitCodes, output, program }
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('type-system CLI commands', () => {
  it('validates type packs with machine-readable output', async () => {
    const root = await temporaryDirectory()
    const packPath = path.join(root, 'platform.typograph-types.json')
    await writeJson(packPath, typePack())
    const harness = commandHarness()

    await harness.program.parseAsync(['node', 'typograph', 'types', 'validate', packPath, '--json'])

    expect(harness.errors).toEqual([])
    expect(harness.exitCodes).toEqual([])
    expect(JSON.parse(harness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({ id: '@acme/platform', typeCount: 1, valid: true })
    )
  })

  it('returns a failing status for an executable-looking type pack', async () => {
    const root = await temporaryDirectory()
    const packPath = path.join(root, 'platform.typograph-types.json')
    await writeJson(packPath, { ...typePack(), moduleUrl: 'https://example.test/plugin.js' })
    const harness = commandHarness()

    await harness.program.parseAsync(['node', 'typograph', 'types', 'validate', packPath])

    expect(harness.output).toEqual([])
    expect(harness.errors[0]).toContain('Executable field')
    expect(harness.exitCodes).toEqual([1])
  })

  it('resolves a frozen project without loading user state', async () => {
    const root = await temporaryDirectory()
    const packSource = './types/platform.typograph-types.json'
    const integrity = await writeJson(path.join(root, packSource), typePack())
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: [packSource],
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity,
          source: packSource,
        },
      ],
    })
    const harness = commandHarness()

    await harness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'resolve',
      root,
      '--frozen',
      '--no-user',
      '--json',
    ])

    expect(harness.errors).toEqual([])
    expect(harness.exitCodes).toEqual([])
    expect(JSON.parse(harness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({
        ok: true,
        types: ['@acme/platform/service'],
      })
    )
  })

  it('validates profiles without installing suggested plugins', async () => {
    const root = await temporaryDirectory()
    const profilePath = path.join(root, 'service.typograph-profile.json')
    await writeJson(profilePath, {
      kind: 'typograph.profile',
      schemaVersion: '1.0.0',
      id: '@acme/service-design',
      version: '1.0.0',
      typePacks: ['@acme/platform'],
      suggestedPlugins: ['@acme/validator'],
    })
    const harness = commandHarness()

    await harness.program.parseAsync([
      'node',
      'typograph',
      'profiles',
      'validate',
      profilePath,
      '--json',
    ])

    expect(harness.errors).toEqual([])
    expect(JSON.parse(harness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({ suggestedPluginCount: 1, valid: true })
    )
  })
})
