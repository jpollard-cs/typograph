import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  MAX_TYPE_SYSTEM_FILE_BYTES,
  TypeSystemFileError,
  findProjectRoot,
  getUserTypeSystemPaths,
  loadInstalledUserArtifacts,
  loadProjectTypeSystemFiles,
  sha256Integrity,
  type UserTypeSystemPaths,
} from '../typeSystemFiles'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-type-system-'))
  temporaryDirectories.push(directory)
  return directory
}

async function writeJson(filePath: string, value: unknown): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const content = `${JSON.stringify(value, null, 2)}\n`
  await writeFile(filePath, content, 'utf8')
  return sha256Integrity(Buffer.from(content))
}

function typePack(id = '@acme/platform', version = '1.0.0') {
  return {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id,
    version,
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
  }
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('type-system filesystem boundaries', () => {
  it('finds a project root from a nested directory and loads locked local artifacts', async () => {
    const root = await temporaryDirectory()
    const nested = path.join(root, 'diagrams', 'architecture')
    await mkdir(nested, { recursive: true })

    const packSource = './types/platform.typograph-types.json'
    const profileSource = './profiles/service.typograph-profile.json'
    const packIntegrity = await writeJson(path.join(root, packSource), typePack())
    const profileIntegrity = await writeJson(path.join(root, profileSource), profile())
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: [packSource],
      profiles: [profileSource],
      defaultProfile: '@acme/service-design',
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity: packIntegrity,
          source: packSource,
        },
      ],
      profiles: [
        {
          id: '@acme/service-design',
          version: '1.0.0',
          integrity: profileIntegrity,
          source: profileSource,
        },
      ],
    })

    expect(await findProjectRoot(nested)).toBe(await realpath(root))
    const loaded = await loadProjectTypeSystemFiles(root)
    expect(loaded.typePacks[0]?.artifact.id).toBe('@acme/platform')
    expect(loaded.typePacks[0]?.integrity).toBe(packIntegrity)
    expect(loaded.profiles[0]?.artifact.id).toBe('@acme/service-design')
    expect(loaded.lockfile?.artifact.typePacks?.[0]?.integrity).toBe(packIntegrity)
  })

  it('rejects a symlink that escapes the project root', async () => {
    const container = await temporaryDirectory()
    const root = path.join(container, 'project')
    const outside = path.join(container, 'outside.typograph-types.json')
    await mkdir(path.join(root, 'types'), { recursive: true })
    await writeJson(outside, typePack())
    await symlink(outside, path.join(root, 'types', 'escape.typograph-types.json'))
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['./types/escape.typograph-types.json'],
    })

    await expect(loadProjectTypeSystemFiles(root)).rejects.toMatchObject({
      code: 'outside-root',
    })
  })

  it('enforces file-size and JSON-complexity limits before schema consumption', async () => {
    const oversizedRoot = await temporaryDirectory()
    const oversizedPack = path.join(oversizedRoot, 'types', 'large.typograph-types.json')
    await mkdir(path.dirname(oversizedPack), { recursive: true })
    await writeFile(oversizedPack, 'x'.repeat(MAX_TYPE_SYSTEM_FILE_BYTES + 1), 'utf8')
    await writeJson(path.join(oversizedRoot, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['./types/large.typograph-types.json'],
    })

    await expect(loadProjectTypeSystemFiles(oversizedRoot)).rejects.toMatchObject({
      code: 'file-too-large',
    })

    const nestedRoot = await temporaryDirectory()
    let nested: unknown = 'leaf'
    for (let depth = 0; depth < 70; depth += 1) nested = { next: nested }
    await writeJson(path.join(nestedRoot, 'types', 'nested.typograph-types.json'), {
      ...typePack(),
      futureMetadata: nested,
    })
    await writeJson(path.join(nestedRoot, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['./types/nested.typograph-types.json'],
    })

    await expect(loadProjectTypeSystemFiles(nestedRoot)).rejects.toMatchObject({
      code: 'artifact-limit',
    })
  })

  it.each(['__proto__', 'prototype', 'constructor'])(
    "rejects the prototype-shaped key '%s' in otherwise valid JSON",
    async (forbiddenKey) => {
      const root = await temporaryDirectory()
      const packPath = path.join(root, 'types', 'platform.typograph-types.json')
      const content = JSON.stringify(typePack()).replace(
        '"types"',
        `"${forbiddenKey}":{"polluted":true},"types"`
      )
      await mkdir(path.dirname(packPath), { recursive: true })
      await writeFile(packPath, content, 'utf8')
      await writeJson(path.join(root, 'typograph.config.json'), {
        kind: 'typograph.config',
        schemaVersion: '1.0.0',
        typePacks: ['./types/platform.typograph-types.json'],
      })

      await expect(loadProjectTypeSystemFiles(root)).rejects.toMatchObject({
        code: 'invalid-artifact',
      })
      expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
    }
  )

  it('loads only explicitly installed user artifacts from bounded data directories', async () => {
    const root = await temporaryDirectory()
    const paths: UserTypeSystemPaths = {
      configFile: path.join(root, 'config', 'config.json'),
      dataDirectory: path.join(root, 'data'),
      packsDirectory: path.join(root, 'data', 'packs'),
      profilesDirectory: path.join(root, 'data', 'profiles'),
    }
    await writeJson(paths.configFile, {
      kind: 'typograph.user-config',
      schemaVersion: '1.0.0',
      defaultProfile: '@acme/service-design',
    })
    await writeJson(
      path.join(paths.packsDirectory, '@acme', 'platform', '1.0.0.typograph-types.json'),
      typePack()
    )
    await writeJson(
      path.join(paths.profilesDirectory, '@acme', 'service-design', '1.0.0.typograph-profile.json'),
      profile()
    )

    const loaded = await loadInstalledUserArtifacts(paths)
    expect(loaded.config?.artifact.defaultProfile).toBe('@acme/service-design')
    expect(loaded.typePacks[0]?.source).toBe('user:@acme/platform@1.0.0')
    expect(loaded.profiles[0]?.source).toBe('user:@acme/service-design@1.0.0')
  })

  it.skipIf(process.platform === 'win32')(
    'rejects a symbolic-link installed artifact root',
    async () => {
      const root = await temporaryDirectory()
      const outside = await temporaryDirectory()
      const paths: UserTypeSystemPaths = {
        configFile: path.join(root, 'config', 'config.json'),
        dataDirectory: path.join(root, 'data'),
        packsDirectory: path.join(root, 'data', 'packs'),
        profilesDirectory: path.join(root, 'data', 'profiles'),
      }
      await writeJson(
        path.join(outside, '@acme', 'platform', '1.0.0.typograph-types.json'),
        typePack()
      )
      await mkdir(path.dirname(paths.packsDirectory), { recursive: true })
      await symlink(outside, paths.packsDirectory)

      await expect(loadInstalledUserArtifacts(paths)).rejects.toMatchObject({
        code: 'unsupported-file',
      })
    }
  )

  it('uses platform-standard user configuration and data roots', () => {
    expect(
      getUserTypeSystemPaths({
        platform: 'linux',
        homeDirectory: '/home/jordan',
        env: { XDG_CONFIG_HOME: '/config', XDG_DATA_HOME: '/data' },
      })
    ).toEqual({
      configFile: '/config/typograph/config.json',
      dataDirectory: '/data/typograph',
      packsDirectory: '/data/typograph/packs',
      profilesDirectory: '/data/typograph/profiles',
    })
    expect(
      getUserTypeSystemPaths({
        platform: 'win32',
        homeDirectory: 'C:\\Users\\jordan',
        env: { APPDATA: 'R:\\Roaming', LOCALAPPDATA: 'L:\\Local' },
      }).packsDirectory
    ).toBe('L:\\Local\\Typograph\\packs')
  })

  it('surfaces filesystem failures as typed errors', async () => {
    const root = await temporaryDirectory()
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['./types/missing.typograph-types.json'],
    })

    try {
      await loadProjectTypeSystemFiles(root)
      throw new Error('Expected loading to fail')
    } catch (error) {
      expect(error).toBeInstanceOf(TypeSystemFileError)
      expect(error).toMatchObject({ code: 'file-not-found' })
    }
  })
})
