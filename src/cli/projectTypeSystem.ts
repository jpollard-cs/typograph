import {
  findProjectRoot,
  getUserTypeSystemPaths,
  loadInstalledUserArtifacts,
  loadProjectTypeSystemFiles,
  type InstalledUserArtifacts,
  type LoadedArtifact,
  type ProjectTypeSystemFiles,
  type UserTypeSystemPaths,
} from './typeSystemFiles'
import {
  resolveTypePacks,
  type ResolvedTypePack,
  type TypePackCandidate,
  type TypePackRequirement,
  type TypeResolutionResult,
} from '../core/typeSystem/resolver'

import type { TLockfile, TProfile, TTypePackDependency } from '../core/typeSystem/schemas'

export type ProjectTypeSystemErrorCode =
  | 'frozen-lock-required'
  | 'lock-mismatch'
  | 'profile-not-found'
  | 'profile-resolution-ambiguous'
  | 'project-not-found'

export class ProjectTypeSystemError extends Error {
  readonly code: ProjectTypeSystemErrorCode

  constructor(code: ProjectTypeSystemErrorCode, message: string) {
    super(message)
    this.name = 'ProjectTypeSystemError'
    this.code = code
  }
}

export interface ResolveProjectTypeSystemOptions {
  builtinCandidates?: readonly TypePackCandidate[]
  documentCandidates?: readonly TypePackCandidate[]
  documentDependencies?: readonly TTypePackDependency[]
  frozen?: boolean
  includeUserArtifacts?: boolean
  userArtifacts?: InstalledUserArtifacts
  userPaths?: UserTypeSystemPaths
}

export interface ProjectTypeSystemResult {
  activeProfile?: LoadedArtifact<TProfile>
  files: ProjectTypeSystemFiles
  resolution: TypeResolutionResult
  userArtifacts: InstalledUserArtifacts
}

interface LockedArtifact {
  id: string
  integrity: string
  source: string
  version: string
}

function emptyUserArtifacts(): InstalledUserArtifacts {
  return { typePacks: [], profiles: [] }
}

function findLockedArtifact(
  entries: readonly LockedArtifact[] | undefined,
  id: string
): LockedArtifact | undefined {
  return entries?.find((entry) => entry.id === id)
}

function assertArtifactMatchesLock(
  artifact: LoadedArtifact<{ id: string; version: string }>,
  entries: readonly LockedArtifact[] | undefined,
  kind: 'profile' | 'type pack'
): void {
  const locked = findLockedArtifact(entries, artifact.artifact.id)
  if (!locked) {
    throw new ProjectTypeSystemError(
      'lock-mismatch',
      `Frozen lockfile has no ${kind} entry for '${artifact.artifact.id}'`
    )
  }

  if (
    locked.version !== artifact.artifact.version ||
    locked.integrity !== artifact.integrity ||
    locked.source !== artifact.source
  ) {
    throw new ProjectTypeSystemError(
      'lock-mismatch',
      `Frozen ${kind} '${artifact.artifact.id}' does not match typograph.lock.json`
    )
  }
}

function requirementForId(id: string, lockfile: TLockfile | undefined): TypePackRequirement {
  const locked = findLockedArtifact(lockfile?.typePacks, id)
  return locked ? { id: locked.id, version: locked.version, integrity: locked.integrity } : { id }
}

function resolveActiveProfile(
  profileId: string | undefined,
  projectProfiles: readonly LoadedArtifact<TProfile>[],
  userProfiles: readonly LoadedArtifact<TProfile>[],
  lockfile: TLockfile | undefined
): LoadedArtifact<TProfile> | undefined {
  if (!profileId) return undefined

  const candidates = [
    ...projectProfiles.map((profile) => ({ profile, priority: 1 })),
    ...userProfiles.map((profile) => ({ profile, priority: 0 })),
  ].filter(({ profile }) => profile.artifact.id === profileId)

  if (candidates.length === 0) {
    throw new ProjectTypeSystemError(
      'profile-not-found',
      `Default profile '${profileId}' is not available from the project or user installation`
    )
  }

  const locked = findLockedArtifact(lockfile?.profiles, profileId)
  const matching = locked
    ? candidates.filter(
        ({ profile }) =>
          profile.artifact.version === locked.version &&
          profile.integrity === locked.integrity &&
          profile.source === locked.source
      )
    : candidates.filter(
        ({ priority }) => priority === Math.max(...candidates.map((item) => item.priority))
      )

  const artifacts = new Set(
    matching.map(
      ({ profile }) => `${profile.artifact.version}\0${profile.integrity}\0${profile.source}`
    )
  )
  if (matching.length === 0 || artifacts.size > 1) {
    throw new ProjectTypeSystemError(
      'profile-resolution-ambiguous',
      `Profile '${profileId}' does not resolve to one locked artifact`
    )
  }

  return matching[0]?.profile
}

function assertFrozenResolution(
  files: ProjectTypeSystemFiles,
  activeProfile: LoadedArtifact<TProfile> | undefined,
  requirements: readonly TypePackRequirement[],
  documentDependencies: readonly TTypePackDependency[]
): void {
  const lockfile = files.lockfile?.artifact
  if (!lockfile) {
    throw new ProjectTypeSystemError(
      'frozen-lock-required',
      'Frozen resolution requires typograph.lock.json'
    )
  }

  files.typePacks.forEach((artifact) => {
    assertArtifactMatchesLock(artifact, lockfile.typePacks, 'type pack')
  })
  files.profiles.forEach((artifact) => {
    assertArtifactMatchesLock(artifact, lockfile.profiles, 'profile')
  })
  if (activeProfile) assertArtifactMatchesLock(activeProfile, lockfile.profiles, 'profile')

  requirements.forEach((requirement) => {
    if (typeof requirement.id !== 'string') return
    const locked = findLockedArtifact(lockfile.typePacks, requirement.id)
    if (!locked) {
      throw new ProjectTypeSystemError(
        'lock-mismatch',
        `Frozen lockfile has no type pack entry for '${requirement.id}'`
      )
    }
  })

  documentDependencies.forEach((dependency) => {
    const locked = findLockedArtifact(lockfile.typePacks, dependency.id)
    if (
      !locked ||
      locked.version !== dependency.version ||
      locked.integrity !== dependency.integrity
    ) {
      throw new ProjectTypeSystemError(
        'lock-mismatch',
        `Document dependency '${dependency.id}' does not match typograph.lock.json`
      )
    }
  })
}

function assertResolvedSourcesMatchLock(
  lockfile: TLockfile,
  packs: readonly ResolvedTypePack[]
): void {
  packs.forEach((resolved) => {
    const locked = findLockedArtifact(lockfile.typePacks, resolved.pack.id)
    if (!locked || locked.source !== resolved.source) {
      throw new ProjectTypeSystemError(
        'lock-mismatch',
        `Resolved source for '${resolved.pack.id}' does not match typograph.lock.json`
      )
    }
  })
}

function projectRequirements(
  files: ProjectTypeSystemFiles,
  activeProfile: LoadedArtifact<TProfile> | undefined,
  documentDependencies: readonly TTypePackDependency[]
): TypePackRequirement[] {
  const localPacksBySource = new Map(files.typePacks.map((artifact) => [artifact.source, artifact]))
  const requirements: TypePackRequirement[] = []

  ;(files.config.artifact.typePacks ?? []).forEach((specifier) => {
    if (specifier.startsWith('./')) {
      const loaded = localPacksBySource.get(specifier)
      if (loaded) {
        requirements.push({
          id: loaded.artifact.id,
          version: loaded.artifact.version,
          integrity: loaded.integrity,
        })
      }
      return
    }
    requirements.push(requirementForId(specifier, files.lockfile?.artifact))
  })

  activeProfile?.artifact.typePacks.forEach((id) => {
    requirements.push(requirementForId(id, files.lockfile?.artifact))
  })
  requirements.push(...documentDependencies)

  return requirements
}

function projectCandidates(
  files: ProjectTypeSystemFiles,
  userArtifacts: InstalledUserArtifacts,
  options: ResolveProjectTypeSystemOptions
): TypePackCandidate[] {
  return [
    ...(options.builtinCandidates ?? []),
    ...userArtifacts.typePacks.map((artifact) => ({
      pack: artifact.artifact,
      integrity: artifact.integrity,
      source: artifact.source,
      layer: 'user' as const,
    })),
    ...files.typePacks.map((artifact) => ({
      pack: artifact.artifact,
      integrity: artifact.integrity,
      source: artifact.source,
      layer: 'project' as const,
    })),
    ...(options.documentCandidates ?? []),
  ]
}

export async function resolveProjectTypeSystem(
  startDirectory: string,
  options: ResolveProjectTypeSystemOptions = {}
): Promise<ProjectTypeSystemResult> {
  const root = await findProjectRoot(startDirectory)
  if (!root) {
    throw new ProjectTypeSystemError(
      'project-not-found',
      `No typograph.config.json was found above '${startDirectory}'`
    )
  }

  const files = await loadProjectTypeSystemFiles(root)
  const userArtifacts =
    options.userArtifacts ??
    (options.includeUserArtifacts === false
      ? emptyUserArtifacts()
      : await loadInstalledUserArtifacts(options.userPaths ?? getUserTypeSystemPaths()))
  const activeProfile = resolveActiveProfile(
    files.config.artifact.defaultProfile,
    files.profiles,
    userArtifacts.profiles,
    files.lockfile?.artifact
  )
  const documentDependencies = options.documentDependencies ?? []
  const requirements = projectRequirements(files, activeProfile, documentDependencies)

  if (options.frozen) {
    assertFrozenResolution(files, activeProfile, requirements, documentDependencies)
  }

  const resolution = resolveTypePacks(
    projectCandidates(files, userArtifacts, options),
    requirements
  )
  if (options.frozen && files.lockfile) {
    assertResolvedSourcesMatchLock(files.lockfile.artifact, resolution.packs)
  }

  return {
    activeProfile,
    files,
    resolution,
    userArtifacts,
  }
}

export function resolvedPackDependencies(
  packs: readonly ResolvedTypePack[]
): TTypePackDependency[] {
  return packs.map(({ pack, integrity }) => ({
    id: pack.id,
    version: pack.version,
    integrity,
  }))
}
