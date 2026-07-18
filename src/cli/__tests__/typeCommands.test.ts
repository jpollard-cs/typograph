import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { Command } from 'commander'
import { afterEach, describe, expect, it } from 'vitest'

import { registerTypeSystemCommands, type TypeCommandIO } from '../typeCommands'
import {
  loadInstalledUserArtifacts,
  sha256Integrity,
  type UserTypeSystemPaths,
} from '../typeSystemFiles'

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

function profile() {
  return {
    kind: 'typograph.profile',
    schemaVersion: '1.0.0',
    id: '@acme/service-design',
    version: '1.0.0',
    typePacks: ['@acme/platform'],
    suggestedPlugins: ['@acme/validator'],
  }
}

function userPaths(root: string): UserTypeSystemPaths {
  return {
    configFile: path.join(root, 'config', 'config.json'),
    dataDirectory: path.join(root, 'data'),
    packsDirectory: path.join(root, 'data', 'packs'),
    profilesDirectory: path.join(root, 'data', 'profiles'),
  }
}

function commandHarness(options: { cwd?: string; userPaths?: UserTypeSystemPaths } = {}): {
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
  registerTypeSystemCommands(program, {
    cwd: options.cwd ? () => options.cwd ?? process.cwd() : undefined,
    io,
    userPaths: options.userPaths,
  })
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
      '--frozen-lockfile',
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

  it('creates and deliberately refreshes a deterministic project lockfile', async () => {
    const root = await temporaryDirectory()
    const paths = userPaths(path.join(root, 'user'))
    const packSource = './types/platform.typograph-types.json'
    const profileSource = './profiles/service.typograph-profile.json'
    const firstIntegrity = await writeJson(path.join(root, packSource), typePack())
    const profileIntegrity = await writeJson(path.join(root, profileSource), profile())
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: [packSource],
      profiles: [profileSource],
      defaultProfile: '@acme/service-design',
    })

    const createHarness = commandHarness({ cwd: root, userPaths: paths })
    await createHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'lock',
      'create',
      '.',
      '--no-user',
      '--json',
    ])

    expect(createHarness.errors).toEqual([])
    expect(createHarness.exitCodes).toEqual([])
    expect(JSON.parse(createHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({
        action: 'created',
        ok: true,
        profileCount: 1,
        typePackCount: 1,
      })
    )
    expect(JSON.parse(await readFile(path.join(root, 'typograph.lock.json'), 'utf8'))).toEqual({
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      profiles: [
        {
          id: '@acme/service-design',
          integrity: profileIntegrity,
          source: profileSource,
          version: '1.0.0',
        },
      ],
      typePacks: [
        {
          id: '@acme/platform',
          integrity: firstIntegrity,
          source: packSource,
          version: '1.0.0',
        },
      ],
    })

    const secondIntegrity = await writeJson(path.join(root, packSource), {
      ...typePack(),
      version: '2.0.0',
    })
    const refreshHarness = commandHarness({ cwd: root, userPaths: paths })
    await refreshHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'lock',
      'refresh',
      '.',
      '--no-user',
      '--json',
    ])

    expect(refreshHarness.errors).toEqual([])
    expect(refreshHarness.exitCodes).toEqual([])
    expect(JSON.parse(refreshHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({ action: 'refreshed', changed: true, ok: true })
    )
    expect(
      JSON.parse(await readFile(path.join(root, 'typograph.lock.json'), 'utf8')).typePacks[0]
    ).toEqual(expect.objectContaining({ integrity: secondIntegrity, version: '2.0.0' }))

    const frozenHarness = commandHarness({ cwd: root, userPaths: paths })
    await frozenHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'resolve',
      '.',
      '--frozen-lockfile',
      '--no-user',
      '--json',
    ])
    expect(JSON.parse(frozenHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({ ok: true, types: ['@acme/platform/service'] })
    )
  })

  it('keeps lock creation and refresh as non-overlapping use cases', async () => {
    const root = await temporaryDirectory()
    const paths = userPaths(path.join(root, 'user'))
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      profiles: ['@acme/missing'],
    })

    const refreshHarness = commandHarness({ cwd: root, userPaths: paths })
    await refreshHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'lock',
      'refresh',
      '.',
      '--no-user',
      '--json',
    ])
    expect(JSON.parse(refreshHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'lock-not-found' }) })
    )
    expect(refreshHarness.exitCodes).toEqual([1])

    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
    })
    const createHarness = commandHarness({ cwd: root, userPaths: paths })
    await createHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'lock',
      'create',
      '.',
      '--no-user',
    ])
    expect(createHarness.exitCodes).toEqual([])

    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      profiles: ['@acme/missing'],
    })
    const duplicateHarness = commandHarness({ cwd: root, userPaths: paths })
    await duplicateHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'lock',
      'create',
      '.',
      '--no-user',
      '--json',
    ])
    expect(JSON.parse(duplicateHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'lock-already-exists' }),
      })
    )
    expect(duplicateHarness.exitCodes).toEqual([1])
  })

  it('installs exact validated pack and profile bytes without replacing either artifact', async () => {
    const root = await temporaryDirectory()
    const paths = userPaths(path.join(root, 'user'))
    const packFile = path.join(root, 'platform.typograph-types.json')
    const profileFile = path.join(root, 'service.typograph-profile.json')
    await writeJson(packFile, typePack())
    await writeJson(profileFile, profile())
    const expectedPack = await readFile(packFile)
    const expectedProfile = await readFile(profileFile)

    const packHarness = commandHarness({ cwd: root, userPaths: paths })
    await packHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'install',
      packFile,
      '--json',
    ])
    const profileHarness = commandHarness({ cwd: root, userPaths: paths })
    await profileHarness.program.parseAsync([
      'node',
      'typograph',
      'profiles',
      'install',
      profileFile,
      '--json',
    ])

    expect(packHarness.exitCodes).toEqual([])
    expect(profileHarness.exitCodes).toEqual([])
    const installedPackPath = path.join(
      paths.packsDirectory,
      '@acme',
      'platform',
      '1.0.0.typograph-types.json'
    )
    const installedProfilePath = path.join(
      paths.profilesDirectory,
      '@acme',
      'service-design',
      '1.0.0.typograph-profile.json'
    )
    expect(await readFile(installedPackPath)).toEqual(expectedPack)
    expect(await readFile(installedProfilePath)).toEqual(expectedProfile)

    const installed = await loadInstalledUserArtifacts(paths)
    expect(installed.typePacks.map(({ source }) => source)).toEqual(['user:@acme/platform@1.0.0'])
    expect(installed.profiles.map(({ source }) => source)).toEqual([
      'user:@acme/service-design@1.0.0',
    ])

    const duplicateHarness = commandHarness({ cwd: root, userPaths: paths })
    await duplicateHarness.program.parseAsync([
      'node',
      'typograph',
      'types',
      'install',
      packFile,
      '--json',
    ])
    expect(JSON.parse(duplicateHarness.output[0] ?? '{}')).toEqual(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'type-pack-already-installed' }),
      })
    )
    expect(duplicateHarness.exitCodes).toEqual([1])
  })

  it.skipIf(process.platform === 'win32')(
    'rejects a symlink that redirects an installation outside user storage',
    async () => {
      const root = await temporaryDirectory()
      const outside = await temporaryDirectory()
      const paths = userPaths(path.join(root, 'user'))
      const packFile = path.join(root, 'platform.typograph-types.json')
      await writeJson(packFile, typePack())
      await mkdir(paths.packsDirectory, { recursive: true })
      const canonicalPacksDirectory = await realpath(paths.packsDirectory)
      await symlink(outside, path.join(paths.packsDirectory, '@acme'))

      const harness = commandHarness({ cwd: root, userPaths: paths })
      await harness.program.parseAsync([
        'node',
        'typograph',
        'types',
        'install',
        packFile,
        '--json',
      ])

      expect(JSON.parse(harness.output[0] ?? '{}')).toEqual(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'unsupported-file',
            filePath: path.join(canonicalPacksDirectory, '@acme'),
          }),
        })
      )
      expect(harness.exitCodes).toEqual([1])
      await expect(
        readFile(path.join(outside, 'platform', '1.0.0.typograph-types.json'))
      ).rejects.toMatchObject({ code: 'ENOENT' })
    }
  )
})
