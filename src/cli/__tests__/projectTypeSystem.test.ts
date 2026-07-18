import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  ProjectTypeSystemError,
  resolveProjectTypeSystem,
  resolvedPackDependencies,
} from '../projectTypeSystem'
import {
  sha256Integrity,
  type InstalledUserArtifacts,
  type LoadedArtifact,
} from '../typeSystemFiles'

import type { TProfile, TTypePack, TUserConfig } from '../../core/typeSystem/schemas'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-project-types-'))
  temporaryDirectories.push(directory)
  return directory
}

async function writeJson(filePath: string, value: unknown): Promise<string> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const content = `${JSON.stringify(value, null, 2)}\n`
  await writeFile(filePath, content, 'utf8')
  return sha256Integrity(Buffer.from(content))
}

function typePack(version = '1.0.0') {
  return {
    kind: 'typograph.type-pack' as const,
    schemaVersion: '1.0.0',
    id: '@acme/platform',
    version,
    types: [{ id: 'service', label: 'Service' }],
  }
}

function profile() {
  return {
    kind: 'typograph.profile' as const,
    schemaVersion: '1.0.0',
    id: '@acme/service-design',
    version: '1.0.0',
    typePacks: ['@acme/platform'],
  }
}

async function createLockedProject(): Promise<{
  packIntegrity: string
  profileIntegrity: string
  root: string
}> {
  const root = await temporaryDirectory()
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
  return { packIntegrity, profileIntegrity, root }
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('resolveProjectTypeSystem', () => {
  it('resolves a frozen project through its profile and emits document dependencies', async () => {
    const { packIntegrity, root } = await createLockedProject()

    const result = await resolveProjectTypeSystem(root, {
      frozen: true,
      includeUserArtifacts: false,
    })

    expect(result.activeProfile?.artifact.id).toBe('@acme/service-design')
    expect(result.resolution.ok).toBe(true)
    expect(result.resolution.types[0]?.id).toBe('@acme/platform/service')
    expect(resolvedPackDependencies(result.resolution.packs)).toEqual([
      {
        id: '@acme/platform',
        version: '1.0.0',
        integrity: packIntegrity,
      },
    ])
  })

  it('requires a lockfile in frozen mode', async () => {
    const root = await temporaryDirectory()
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
    })

    await expect(
      resolveProjectTypeSystem(root, { frozen: true, includeUserArtifacts: false })
    ).rejects.toMatchObject({ code: 'frozen-lock-required' })
  })

  it('detects a locally modified artifact before frozen resolution', async () => {
    const { root } = await createLockedProject()
    await writeJson(path.join(root, 'types', 'platform.typograph-types.json'), typePack('1.0.1'))

    await expect(
      resolveProjectTypeSystem(root, { frozen: true, includeUserArtifacts: false })
    ).rejects.toMatchObject({ code: 'lock-mismatch' })
  })

  it('resolves an explicitly installed user pack by a frozen ID reference', async () => {
    const root = await temporaryDirectory()
    const artifact = typePack()
    const content = `${JSON.stringify(artifact, null, 2)}\n`
    const integrity = sha256Integrity(Buffer.from(content))
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['@acme/platform'],
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity,
          source: 'user:@acme/platform@1.0.0',
        },
      ],
    })
    const userPack: LoadedArtifact<TTypePack> = {
      artifact,
      filePath: '/installed/platform.typograph-types.json',
      integrity,
      source: 'user:@acme/platform@1.0.0',
    }
    const userArtifacts: InstalledUserArtifacts = { typePacks: [userPack], profiles: [] }

    const result = await resolveProjectTypeSystem(root, {
      frozen: true,
      userArtifacts,
    })

    expect(result.resolution.ok).toBe(true)
    expect(result.resolution.packs[0]?.layer).toBe('user')
  })

  it('requires the resolved user source to match the frozen lock source', async () => {
    const root = await temporaryDirectory()
    const artifact = typePack()
    const integrity = sha256Integrity(Buffer.from(`${JSON.stringify(artifact, null, 2)}\n`))
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['@acme/platform'],
    })
    await writeJson(path.join(root, 'typograph.lock.json'), {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      typePacks: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity,
          source: 'user:@acme/platform@1.0.0',
        },
      ],
    })

    await expect(
      resolveProjectTypeSystem(root, {
        frozen: true,
        userArtifacts: {
          typePacks: [
            {
              artifact,
              filePath: '/another-source/platform.typograph-types.json',
              integrity,
              source: 'user:@acme/platform-copy@1.0.0',
            },
          ],
          profiles: [],
        },
      })
    ).rejects.toMatchObject({ code: 'lock-mismatch' })
  })

  it('does not silently apply a user default profile to an existing project', async () => {
    const root = await temporaryDirectory()
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
    })
    const userConfig: LoadedArtifact<TUserConfig> = {
      artifact: {
        kind: 'typograph.user-config',
        schemaVersion: '1.0.0',
        defaultProfile: '@acme/service-design',
      },
      filePath: '/installed/config.json',
      integrity: `sha256-${'A'.repeat(43)}=`,
      source: 'user:config',
    }
    const userProfile: LoadedArtifact<TProfile> = {
      artifact: profile(),
      filePath: '/installed/service.typograph-profile.json',
      integrity: `sha256-${'B'.repeat(43)}=`,
      source: 'user:@acme/service-design@1.0.0',
    }

    const result = await resolveProjectTypeSystem(root, {
      userArtifacts: { config: userConfig, typePacks: [], profiles: [userProfile] },
    })

    expect(result.activeProfile).toBeUndefined()
    expect(result.resolution.packs).toEqual([])
  })

  it('locks configured profiles without applying packs from a non-active profile', async () => {
    const root = await temporaryDirectory()
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      profiles: ['@acme/service-design'],
    })
    const profileArtifact = profile()
    const profileContent = `${JSON.stringify(profileArtifact, null, 2)}\n`
    const packArtifact = typePack()
    const packContent = `${JSON.stringify(packArtifact, null, 2)}\n`

    const result = await resolveProjectTypeSystem(root, {
      userArtifacts: {
        profiles: [
          {
            artifact: profileArtifact,
            filePath: '/installed/service.typograph-profile.json',
            integrity: sha256Integrity(Buffer.from(profileContent)),
            source: 'user:@acme/service-design@1.0.0',
          },
        ],
        typePacks: [
          {
            artifact: packArtifact,
            filePath: '/installed/platform.typograph-types.json',
            integrity: sha256Integrity(Buffer.from(packContent)),
            source: 'user:@acme/platform@1.0.0',
          },
        ],
      },
    })

    expect(result.activeProfile).toBeUndefined()
    expect(result.resolvedProfiles.map(({ artifact }) => artifact.id)).toEqual([
      '@acme/service-design',
    ])
    expect(result.resolution.packs).toEqual([])
  })

  it('describes profile ambiguity without implying that an absent lockfile was used', async () => {
    const root = await temporaryDirectory()
    const firstSource = './profiles/service-one.typograph-profile.json'
    const secondSource = './profiles/service-two.typograph-profile.json'
    await writeJson(path.join(root, firstSource), profile())
    await writeJson(path.join(root, secondSource), { ...profile(), version: '2.0.0' })
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      profiles: [firstSource, secondSource, '@acme/service-design'],
    })

    await expect(
      resolveProjectTypeSystem(root, { includeUserArtifacts: false })
    ).rejects.toMatchObject({
      code: 'profile-resolution-ambiguous',
      message:
        "Profile '@acme/service-design' resolves to multiple distinct artifacts at the same precedence",
    })
  })

  it('returns an unresolved diagnostic instead of rewriting or substituting a missing pack', async () => {
    const root = await temporaryDirectory()
    await writeJson(path.join(root, 'typograph.config.json'), {
      kind: 'typograph.config',
      schemaVersion: '1.0.0',
      typePacks: ['@acme/platform'],
    })

    const result = await resolveProjectTypeSystem(root, { includeUserArtifacts: false })
    expect(result.resolution.ok).toBe(false)
    expect(result.resolution.diagnostics).toEqual([
      expect.objectContaining({ code: 'missing-pack', packId: '@acme/platform' }),
    ])
  })

  it('uses typed errors for missing projects', async () => {
    const root = await temporaryDirectory()

    try {
      await resolveProjectTypeSystem(root, { includeUserArtifacts: false })
      throw new Error('Expected project resolution to fail')
    } catch (error) {
      expect(error).toBeInstanceOf(ProjectTypeSystemError)
      expect(error).toMatchObject({ code: 'project-not-found' })
    }
  })
})
