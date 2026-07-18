import { randomBytes } from 'node:crypto'
import { lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises'
import * as path from 'node:path'

import { ProjectTypeSystemLockMapper } from './ProjectTypeSystemLockMapper'
import {
  MAX_TYPE_SYSTEM_FILE_BYTES,
  PROJECT_LOCK_FILENAME,
  sha256Integrity,
  type LoadedArtifactFile,
  type UserTypeSystemPaths,
} from '../../typeSystemFiles'

import type { TProfile, TTypePack } from '../../../core/typeSystem/schemas'
import type {
  CreateProjectLockPersistenceResult,
  InstallArtifactPersistenceResult,
  RefreshProjectLockPersistenceResult,
  TypeSystemRepository,
} from '../application/ports'
import type { ProjectTypeSystemLock } from '../domain/ProjectTypeSystemLock'
import type { Stats } from 'node:fs'

export type TypeSystemPersistenceErrorCode = 'integrity-changed' | 'unsupported-file'

export class TypeSystemPersistenceError extends Error {
  readonly code: TypeSystemPersistenceErrorCode
  readonly filePath: string

  constructor(code: TypeSystemPersistenceErrorCode, filePath: string, message: string) {
    super(message)
    this.name = 'TypeSystemPersistenceError'
    this.code = code
    this.filePath = filePath
  }
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

async function writeCreateOnly(
  filePath: string,
  bytes: Uint8Array
): Promise<'created' | 'already-exists'> {
  let handle
  let created = false
  try {
    handle = await open(filePath, 'wx', 0o644)
    created = true
    await handle.writeFile(bytes)
    await handle.sync()
    return 'created'
  } catch (error) {
    await handle?.close().catch(() => undefined)
    handle = undefined
    if (created) await unlink(filePath).catch(() => undefined)
    if (isNodeError(error) && error.code === 'EEXIST') return 'already-exists'
    throw error
  } finally {
    await handle?.close()
  }
}

async function ensureArtifactDirectory(
  rootDirectory: string,
  segments: readonly string[]
): Promise<string> {
  await mkdir(rootDirectory, { recursive: true, mode: 0o755 })
  const rootStats = await lstat(rootDirectory)
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
    throw new TypeSystemPersistenceError(
      'unsupported-file',
      rootDirectory,
      `Installed artifact root '${rootDirectory}' is not a regular directory`
    )
  }
  let current = await realpath(rootDirectory)

  for (const segment of segments) {
    const next = path.join(current, segment)
    try {
      await mkdir(next, { mode: 0o755 })
    } catch (error) {
      if (!isNodeError(error) || error.code !== 'EEXIST') throw error
    }

    const stats = await lstat(next)
    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      throw new TypeSystemPersistenceError(
        'unsupported-file',
        next,
        `Installed artifact path '${next}' is not a regular directory`
      )
    }
    current = next
  }

  return current
}

async function installArtifact<T extends { id: string; version: string }>(request: {
  artifact: LoadedArtifactFile<T>
  rootDirectory: string
  suffix: '.typograph-profile.json' | '.typograph-types.json'
}): Promise<InstallArtifactPersistenceResult> {
  if (sha256Integrity(request.artifact.bytes) !== request.artifact.integrity) {
    throw new TypeSystemPersistenceError(
      'integrity-changed',
      request.artifact.filePath,
      `Artifact '${request.artifact.filePath}' changed after validation`
    )
  }

  const [scope, name, ...unexpected] = request.artifact.artifact.id.split('/')
  if (!scope || !name || unexpected.length > 0) {
    throw new Error(`Type-system artifact ID invariant failed: '${request.artifact.artifact.id}'`)
  }

  const directory = await ensureArtifactDirectory(request.rootDirectory, [scope, name])
  const filePath = path.join(directory, `${request.artifact.artifact.version}${request.suffix}`)
  const status = await writeCreateOnly(filePath, request.artifact.bytes)
  return { status: status === 'created' ? 'installed' : status, filePath }
}

async function readRegularFile(filePath: string): Promise<{ bytes: Buffer; stats: Stats }> {
  const pathStats = await lstat(filePath)
  if (!pathStats.isFile() || pathStats.isSymbolicLink()) {
    throw new TypeSystemPersistenceError(
      'unsupported-file',
      filePath,
      `Refusing to replace non-regular lockfile '${filePath}'`
    )
  }

  const handle = await open(filePath, 'r')
  try {
    const stats = await handle.stat()
    if (!sameFileVersion(pathStats, stats)) {
      throw new TypeSystemPersistenceError(
        'unsupported-file',
        filePath,
        `Lockfile '${filePath}' changed before it could be read`
      )
    }
    if (stats.size > MAX_TYPE_SYSTEM_FILE_BYTES) {
      throw new TypeSystemPersistenceError(
        'unsupported-file',
        filePath,
        `Lockfile '${filePath}' exceeds ${MAX_TYPE_SYSTEM_FILE_BYTES} bytes`
      )
    }

    const buffer = Buffer.alloc(stats.size + 1)
    let offset = 0
    while (offset < buffer.byteLength) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.byteLength - offset, offset)
      if (bytesRead === 0) break
      offset += bytesRead
    }
    if (offset !== stats.size) {
      throw new TypeSystemPersistenceError(
        'unsupported-file',
        filePath,
        `Lockfile '${filePath}' changed while it was being read`
      )
    }
    return { bytes: buffer.subarray(0, offset), stats }
  } finally {
    await handle.close()
  }
}

function sameFileVersion(left: Stats, right: Stats): boolean {
  return (
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.mode === right.mode &&
    left.mtimeMs === right.mtimeMs &&
    left.size === right.size
  )
}

async function writeReplacement(request: {
  bytes: Uint8Array
  expectedStats: Stats
  filePath: string
}): Promise<'replaced' | 'not-found' | 'changed-concurrently'> {
  const temporaryPath = path.join(
    path.dirname(request.filePath),
    `.${path.basename(request.filePath)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`
  )
  let handle
  try {
    handle = await open(temporaryPath, 'wx', request.expectedStats.mode)
    await handle.writeFile(request.bytes)
    await handle.sync()
    await handle.close()
    handle = undefined

    let currentStats: Stats
    try {
      currentStats = await lstat(request.filePath)
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return 'not-found'
      throw error
    }
    if (!sameFileVersion(request.expectedStats, currentStats)) return 'changed-concurrently'

    await rename(temporaryPath, request.filePath)
    return 'replaced'
  } finally {
    await handle?.close().catch(() => undefined)
    await unlink(temporaryPath).catch(() => undefined)
  }
}

export class FileSystemTypeSystemRepository implements TypeSystemRepository {
  async createProjectLock(request: {
    lock: ProjectTypeSystemLock
    projectRoot: string
  }): Promise<CreateProjectLockPersistenceResult> {
    const filePath = path.join(request.projectRoot, PROJECT_LOCK_FILENAME)
    const bytes = Buffer.from(ProjectTypeSystemLockMapper.toJson(request.lock), 'utf8')
    const status = await writeCreateOnly(filePath, bytes)
    return { status, filePath }
  }

  async refreshProjectLock(request: {
    expectedIntegrity: string
    lock: ProjectTypeSystemLock
    projectRoot: string
  }): Promise<RefreshProjectLockPersistenceResult> {
    const filePath = path.join(request.projectRoot, PROJECT_LOCK_FILENAME)
    let current: { bytes: Buffer; stats: Stats }
    try {
      current = await readRegularFile(filePath)
    } catch (error) {
      if (isNodeError(error) && error.code === 'ENOENT') return { status: 'not-found', filePath }
      throw error
    }
    if (sha256Integrity(current.bytes) !== request.expectedIntegrity) {
      return { status: 'changed-concurrently', filePath }
    }

    const bytes = Buffer.from(ProjectTypeSystemLockMapper.toJson(request.lock), 'utf8')
    if (current.bytes.equals(bytes)) return { status: 'unchanged', filePath }

    const status = await writeReplacement({
      bytes,
      expectedStats: current.stats,
      filePath,
    })
    return { status, filePath }
  }

  installProfile(request: {
    profile: LoadedArtifactFile<TProfile>
    userPaths: UserTypeSystemPaths
  }): Promise<InstallArtifactPersistenceResult> {
    return installArtifact({
      artifact: request.profile,
      rootDirectory: request.userPaths.profilesDirectory,
      suffix: '.typograph-profile.json',
    })
  }

  installTypePack(request: {
    typePack: LoadedArtifactFile<TTypePack>
    userPaths: UserTypeSystemPaths
  }): Promise<InstallArtifactPersistenceResult> {
    return installArtifact({
      artifact: request.typePack,
      rootDirectory: request.userPaths.packsDirectory,
      suffix: '.typograph-types.json',
    })
  }
}
