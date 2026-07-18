import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  loadTypePackFileWithBytes,
  sha256Integrity,
  type UserTypeSystemPaths,
} from '../../../typeSystemFiles'
import { ProjectTypeSystemLock } from '../../domain/ProjectTypeSystemLock'
import {
  FileSystemTypeSystemRepository,
  TypeSystemPersistenceError,
} from '../FileSystemTypeSystemRepository'

const temporaryDirectories: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'typograph-type-store-'))
  temporaryDirectories.push(directory)
  return directory
}

function userPaths(root: string): UserTypeSystemPaths {
  return {
    configFile: path.join(root, 'config', 'config.json'),
    dataDirectory: path.join(root, 'data'),
    packsDirectory: path.join(root, 'data', 'packs'),
    profilesDirectory: path.join(root, 'data', 'profiles'),
  }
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

afterEach(async () => {
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  )
})

describe('FileSystemTypeSystemRepository', () => {
  it('fails loudly when validated artifact bytes are mutated before installation', async () => {
    const root = await temporaryDirectory()
    const sourceFile = path.join(root, 'platform.typograph-types.json')
    await writeFile(sourceFile, `${JSON.stringify(typePack(), null, 2)}\n`, 'utf8')
    const loaded = await loadTypePackFileWithBytes(sourceFile)
    loaded.bytes[0] = loaded.bytes[0] === 0x20 ? 0x21 : 0x20

    const repository = new FileSystemTypeSystemRepository()
    await expect(
      repository.installTypePack({ typePack: loaded, userPaths: userPaths(root) })
    ).rejects.toMatchObject({ code: 'integrity-changed' })
  })

  it('returns changed-concurrently instead of replacing a stale lockfile', async () => {
    const root = await temporaryDirectory()
    const filePath = path.join(root, 'typograph.lock.json')
    const current = '{"kind":"typograph.lock","schemaVersion":"1.0.0"}\n'
    await writeFile(filePath, current, 'utf8')
    const repository = new FileSystemTypeSystemRepository()

    const result = await repository.refreshProjectLock({
      expectedIntegrity: `sha256-${'A'.repeat(43)}=`,
      lock: ProjectTypeSystemLock.capture({ profiles: [], typePacks: [] }),
      projectRoot: root,
    })

    expect(result).toEqual({ status: 'changed-concurrently', filePath })
    expect(await readFile(filePath, 'utf8')).toBe(current)
  })

  it.skipIf(process.platform === 'win32')(
    'refuses to replace a lockfile through a symbolic link',
    async () => {
      const root = await temporaryDirectory()
      const outside = await temporaryDirectory()
      const target = path.join(outside, 'target.json')
      const content = '{"kind":"typograph.lock","schemaVersion":"1.0.0"}\n'
      await writeFile(target, content, 'utf8')
      await symlink(target, path.join(root, 'typograph.lock.json'))
      const repository = new FileSystemTypeSystemRepository()

      const operation = repository.refreshProjectLock({
        expectedIntegrity: sha256Integrity(Buffer.from(content)),
        lock: ProjectTypeSystemLock.capture({ profiles: [], typePacks: [] }),
        projectRoot: root,
      })

      await expect(operation).rejects.toBeInstanceOf(TypeSystemPersistenceError)
      await expect(operation).rejects.toMatchObject({ code: 'unsupported-file' })
      expect(await readFile(target, 'utf8')).toBe(content)
    }
  )

  it.skipIf(process.platform === 'win32')(
    'refuses to install through a symbolic-link artifact root',
    async () => {
      const root = await temporaryDirectory()
      const outside = await temporaryDirectory()
      const sourceFile = path.join(root, 'platform.typograph-types.json')
      await writeFile(sourceFile, `${JSON.stringify(typePack(), null, 2)}\n`, 'utf8')
      const loaded = await loadTypePackFileWithBytes(sourceFile)
      const paths = userPaths(path.join(root, 'user'))
      await mkdir(path.dirname(paths.packsDirectory), { recursive: true })
      await symlink(outside, paths.packsDirectory)

      const repository = new FileSystemTypeSystemRepository()
      const operation = repository.installTypePack({ typePack: loaded, userPaths: paths })

      await expect(operation).rejects.toMatchObject({ code: 'unsupported-file' })
      expect(await readdir(outside)).toEqual([])
    }
  )

  it('creates nested install directories and preserves validated bytes', async () => {
    const root = await temporaryDirectory()
    const sourceFile = path.join(root, 'platform.typograph-types.json')
    const content = `${JSON.stringify(typePack(), null, 2)}\n`
    await writeFile(sourceFile, content, 'utf8')
    const loaded = await loadTypePackFileWithBytes(sourceFile)
    const paths = userPaths(path.join(root, 'user'))
    await mkdir(paths.dataDirectory, { recursive: true })

    const repository = new FileSystemTypeSystemRepository()
    const result = await repository.installTypePack({ typePack: loaded, userPaths: paths })

    expect(result.status).toBe('installed')
    expect(await readFile(result.filePath, 'utf8')).toBe(content)
  })
})
