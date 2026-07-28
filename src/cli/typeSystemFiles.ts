import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, lstat, open, readdir, realpath, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import * as path from 'node:path'

import { isContainedPath } from './pathSecurity'
import {
  MAX_TYPE_SYSTEM_FILE_BYTES,
  MAX_TYPE_SYSTEM_JSON_DEPTH,
  MAX_TYPE_SYSTEM_JSON_VALUES,
} from '../core/json/jsonSafety'
import {
  TypeSystemParseError,
  parseTypedTypeSystemArtifactBytes,
} from '../core/typeSystem/parseTypePackArtifact'
import {
  LockfileSchema,
  ProfileSchema,
  ProjectConfigSchema,
  TypePackSchema,
  UserConfigSchema,
  type TLockfile,
  type TProfile,
  type TProjectConfig,
  type TTypePack,
  type TUserConfig,
} from '../core/typeSystem/schemas'

import type { ZodType } from 'zod'

export const PROJECT_CONFIG_FILENAME = 'typograph.config.json'
export const PROJECT_LOCK_FILENAME = 'typograph.lock.json'
export { MAX_TYPE_SYSTEM_FILE_BYTES, MAX_TYPE_SYSTEM_JSON_DEPTH, MAX_TYPE_SYSTEM_JSON_VALUES }
const MAX_INSTALLED_ARTIFACTS = 512
const MAX_INSTALL_DIRECTORY_ENTRIES = 4096
const MAX_INSTALL_DIRECTORY_DEPTH = 4

export type TypeSystemFileErrorCode =
  | 'artifact-limit'
  | 'file-not-found'
  | 'file-too-large'
  | 'invalid-artifact'
  | 'invalid-json'
  | 'outside-root'
  | 'unsupported-file'

export class TypeSystemFileError extends Error {
  readonly code: TypeSystemFileErrorCode
  readonly filePath: string

  constructor(code: TypeSystemFileErrorCode, filePath: string, message: string) {
    super(message)
    this.name = 'TypeSystemFileError'
    this.code = code
    this.filePath = filePath
  }
}

export interface LoadedArtifact<T> {
  artifact: T
  filePath: string
  integrity: string
  source: string
}

export interface LoadedArtifactFile<T> extends LoadedArtifact<T> {
  bytes: Uint8Array
}

export interface ProjectTypeSystemFiles {
  root: string
  config: LoadedArtifact<TProjectConfig>
  lockfile?: LoadedArtifact<TLockfile>
  typePacks: LoadedArtifact<TTypePack>[]
  profiles: LoadedArtifact<TProfile>[]
}

export interface UserTypeSystemPaths {
  configFile: string
  dataDirectory: string
  packsDirectory: string
  profilesDirectory: string
}

export interface UserPathOptions {
  env?: Readonly<Record<string, string | undefined>>
  homeDirectory?: string
  platform?: NodeJS.Platform
}

export interface InstalledUserArtifacts {
  config?: LoadedArtifact<TUserConfig>
  typePacks: LoadedArtifact<TTypePack>[]
  profiles: LoadedArtifact<TProfile>[]
}

interface ReadArtifactOptions<T> {
  containmentRoot: string
  filePath: string
  schema: ZodType<T>
  source: string
}

async function mapArtifacts<T, U>(
  values: readonly T[],
  callback: (value: T) => Promise<U>
): Promise<U[]> {
  const mapped: U[] = []
  for (const value of values) mapped.push(await callback(value))
  return mapped
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && 'code' in error
}

export function sha256Integrity(content: Uint8Array): string {
  return `sha256-${createHash('sha256').update(content).digest('base64')}`
}

function mapTypeSystemParseError(
  error: TypeSystemParseError,
  filePath: string
): TypeSystemFileError {
  return new TypeSystemFileError(error.code, filePath, error.message)
}

async function readArtifactFile<T>({
  containmentRoot,
  filePath,
  schema,
  source,
}: ReadArtifactOptions<T>): Promise<LoadedArtifactFile<T>> {
  let canonicalRoot: string
  let canonicalFile: string
  try {
    ;[canonicalRoot, canonicalFile] = await Promise.all([
      realpath(containmentRoot),
      realpath(filePath),
    ])
  } catch (error) {
    throw new TypeSystemFileError(
      'file-not-found',
      filePath,
      `Unable to read type-system artifact '${filePath}': ${error instanceof Error ? error.message : String(error)}`
    )
  }

  if (!isContainedPath(canonicalRoot, canonicalFile, { allowRoot: true })) {
    throw new TypeSystemFileError(
      'outside-root',
      filePath,
      `Type-system artifact '${filePath}' resolves outside '${containmentRoot}'`
    )
  }

  const handle = await open(canonicalFile, 'r')
  let bytes: Buffer
  try {
    const fileStats = await handle.stat()
    if (!fileStats.isFile()) {
      throw new TypeSystemFileError(
        'unsupported-file',
        filePath,
        `Type-system artifact '${filePath}' is not a regular file`
      )
    }
    if (fileStats.size > MAX_TYPE_SYSTEM_FILE_BYTES) {
      throw new TypeSystemFileError(
        'file-too-large',
        filePath,
        `Type-system artifact '${filePath}' exceeds ${MAX_TYPE_SYSTEM_FILE_BYTES} bytes`
      )
    }

    const buffer = Buffer.alloc(fileStats.size + 1)
    let offset = 0
    while (offset < buffer.byteLength) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.byteLength - offset, offset)
      if (bytesRead === 0) break
      offset += bytesRead
    }
    if (offset !== fileStats.size) {
      throw new TypeSystemFileError(
        'unsupported-file',
        filePath,
        `Type-system artifact '${filePath}' changed while it was being read`
      )
    }
    bytes = buffer.subarray(0, offset)
  } finally {
    await handle.close()
  }

  let artifact: T
  try {
    ;({ artifact } = parseTypedTypeSystemArtifactBytes(bytes, filePath, schema))
  } catch (error) {
    if (error instanceof TypeSystemParseError) {
      throw mapTypeSystemParseError(error, filePath)
    }
    throw error
  }

  return {
    artifact,
    bytes,
    filePath: canonicalFile,
    integrity: sha256Integrity(bytes),
    source,
  }
}

async function readArtifact<T>(options: ReadArtifactOptions<T>): Promise<LoadedArtifact<T>> {
  const loaded = await readArtifactFile(options)
  return {
    artifact: loaded.artifact,
    filePath: loaded.filePath,
    integrity: loaded.integrity,
    source: loaded.source,
  }
}

export async function loadTypePackFile(
  filePath: string,
  containmentRoot: string = path.dirname(filePath),
  source: string = `./${path.basename(filePath)}`
): Promise<LoadedArtifact<TTypePack>> {
  return readArtifact({ containmentRoot, filePath, schema: TypePackSchema, source })
}

export async function loadTypePackFileWithBytes(
  filePath: string,
  containmentRoot: string = path.dirname(filePath),
  source: string = `./${path.basename(filePath)}`
): Promise<LoadedArtifactFile<TTypePack>> {
  return readArtifactFile({ containmentRoot, filePath, schema: TypePackSchema, source })
}

export async function loadProfileFile(
  filePath: string,
  containmentRoot: string = path.dirname(filePath),
  source: string = `./${path.basename(filePath)}`
): Promise<LoadedArtifact<TProfile>> {
  return readArtifact({ containmentRoot, filePath, schema: ProfileSchema, source })
}

export async function loadProfileFileWithBytes(
  filePath: string,
  containmentRoot: string = path.dirname(filePath),
  source: string = `./${path.basename(filePath)}`
): Promise<LoadedArtifactFile<TProfile>> {
  return readArtifactFile({ containmentRoot, filePath, schema: ProfileSchema, source })
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath, constants.F_OK)
    return true
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return false
    throw error
  }
}

export async function findProjectRoot(startDirectory: string): Promise<string | undefined> {
  let current = path.resolve(startDirectory)
  const startStats = await stat(current)
  if (startStats.isFile()) current = path.dirname(current)

  while (true) {
    if (await pathExists(path.join(current, PROJECT_CONFIG_FILENAME))) return realpath(current)
    const parent = path.dirname(current)
    if (parent === current) return undefined
    current = parent
  }
}

export async function loadProjectTypeSystemFiles(
  projectRoot: string
): Promise<ProjectTypeSystemFiles> {
  const root = await realpath(projectRoot)
  const configPath = path.join(root, PROJECT_CONFIG_FILENAME)
  const config = await readArtifact({
    containmentRoot: root,
    filePath: configPath,
    schema: ProjectConfigSchema,
    source: `./${PROJECT_CONFIG_FILENAME}`,
  })

  const lockPath = path.join(root, PROJECT_LOCK_FILENAME)
  const lockfile = (await pathExists(lockPath))
    ? await readArtifact({
        containmentRoot: root,
        filePath: lockPath,
        schema: LockfileSchema,
        source: `./${PROJECT_LOCK_FILENAME}`,
      })
    : undefined

  const typePackSources = (config.artifact.typePacks ?? []).filter((specifier) =>
    specifier.startsWith('./')
  )
  const profileSources = (config.artifact.profiles ?? []).filter((specifier) =>
    specifier.startsWith('./')
  )

  const typePacks = await mapArtifacts(typePackSources, (source) =>
    readArtifact({
      containmentRoot: root,
      filePath: path.resolve(root, source),
      schema: TypePackSchema,
      source,
    })
  )
  const profiles = await mapArtifacts(profileSources, (source) =>
    readArtifact({
      containmentRoot: root,
      filePath: path.resolve(root, source),
      schema: ProfileSchema,
      source,
    })
  )

  return { root, config, lockfile, typePacks, profiles }
}

export function getUserTypeSystemPaths(options: UserPathOptions = {}): UserTypeSystemPaths {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const homeDirectory = options.homeDirectory ?? homedir()
  const pathApi = platform === 'win32' ? path.win32 : path.posix

  let configDirectory: string
  let dataDirectory: string
  if (platform === 'darwin') {
    dataDirectory = pathApi.join(homeDirectory, 'Library', 'Application Support', 'Typograph')
    configDirectory = dataDirectory
  } else if (platform === 'win32') {
    configDirectory = pathApi.join(
      env.APPDATA ?? pathApi.join(homeDirectory, 'AppData', 'Roaming'),
      'Typograph'
    )
    dataDirectory = pathApi.join(
      env.LOCALAPPDATA ?? pathApi.join(homeDirectory, 'AppData', 'Local'),
      'Typograph'
    )
  } else {
    configDirectory = pathApi.join(
      env.XDG_CONFIG_HOME ?? pathApi.join(homeDirectory, '.config'),
      'typograph'
    )
    dataDirectory = pathApi.join(
      env.XDG_DATA_HOME ?? pathApi.join(homeDirectory, '.local', 'share'),
      'typograph'
    )
  }

  return {
    configFile: pathApi.join(configDirectory, 'config.json'),
    dataDirectory,
    packsDirectory: pathApi.join(dataDirectory, 'packs'),
    profilesDirectory: pathApi.join(dataDirectory, 'profiles'),
  }
}

async function findInstalledArtifacts(directory: string, suffix: string): Promise<string[]> {
  if (!(await pathExists(directory))) return []

  const rootStats = await lstat(directory)
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
    throw new TypeSystemFileError(
      'unsupported-file',
      directory,
      `Installed artifact root '${directory}' is not a regular directory`
    )
  }

  const files: string[] = []
  const pending: Array<{ directory: string; depth: number }> = [{ directory, depth: 0 }]
  let entriesVisited = 0

  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break

    const entries = await readdir(current.directory, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      entriesVisited += 1
      if (entriesVisited > MAX_INSTALL_DIRECTORY_ENTRIES) {
        throw new TypeSystemFileError(
          'artifact-limit',
          directory,
          `Installed artifact directory '${directory}' contains too many entries`
        )
      }

      const entryPath = path.join(current.directory, entry.name)
      if (entry.isSymbolicLink()) {
        throw new TypeSystemFileError(
          'unsupported-file',
          entryPath,
          `Symbolic links are not allowed in installed artifact directories`
        )
      }
      if (entry.isDirectory()) {
        if (current.depth >= MAX_INSTALL_DIRECTORY_DEPTH) {
          throw new TypeSystemFileError(
            'artifact-limit',
            entryPath,
            `Installed artifact directory '${directory}' is nested too deeply`
          )
        }
        pending.push({ directory: entryPath, depth: current.depth + 1 })
      } else if (entry.isFile() && entry.name.endsWith(suffix)) {
        files.push(entryPath)
        if (files.length > MAX_INSTALLED_ARTIFACTS) {
          throw new TypeSystemFileError(
            'artifact-limit',
            directory,
            `Installed artifact directory '${directory}' contains too many artifacts`
          )
        }
      }
    }
  }

  return files.sort((left, right) => left.localeCompare(right))
}

export async function loadInstalledUserArtifacts(
  paths: UserTypeSystemPaths = getUserTypeSystemPaths()
): Promise<InstalledUserArtifacts> {
  const config = (await pathExists(paths.configFile))
    ? await readArtifact({
        containmentRoot: path.dirname(paths.configFile),
        filePath: paths.configFile,
        schema: UserConfigSchema,
        source: 'user:config',
      })
    : undefined

  const packFiles = await findInstalledArtifacts(paths.packsDirectory, '.typograph-types.json')
  const profileFiles = await findInstalledArtifacts(
    paths.profilesDirectory,
    '.typograph-profile.json'
  )
  const typePacks = await mapArtifacts(packFiles, async (filePath) => {
    const loaded = await readArtifact({
      containmentRoot: paths.packsDirectory,
      filePath,
      schema: TypePackSchema,
      source: `user-file:${path.relative(paths.packsDirectory, filePath)}`,
    })
    return {
      ...loaded,
      source: `user:${loaded.artifact.id}@${loaded.artifact.version}`,
    }
  })
  const profiles = await mapArtifacts(profileFiles, async (filePath) => {
    const loaded = await readArtifact({
      containmentRoot: paths.profilesDirectory,
      filePath,
      schema: ProfileSchema,
      source: `user-file:${path.relative(paths.profilesDirectory, filePath)}`,
    })
    return {
      ...loaded,
      source: `user:${loaded.artifact.id}@${loaded.artifact.version}`,
    }
  })

  return { config, typePacks, profiles }
}
