import type { TypeResolutionResult } from '../../../core/typeSystem/resolver'
import type { TProfile, TTypePack } from '../../../core/typeSystem/schemas'
import type { LoadedArtifact, LoadedArtifactFile, UserTypeSystemPaths } from '../../typeSystemFiles'
import type { ProjectTypeSystemLock } from '../domain/ProjectTypeSystemLock'

export interface ResolveProjectForLockRequest {
  includeUserArtifacts: boolean
  startDirectory: string
  userPaths: UserTypeSystemPaths
}

export interface InspectProjectLockRequest {
  startDirectory: string
}

export interface LoadArtifactRequest {
  sourceFile: string
}

export type ProjectLockTarget =
  | { readonly status: 'absent'; readonly filePath: string }
  | { readonly status: 'present'; readonly filePath: string }

export type ProjectLockSnapshot =
  | { readonly status: 'absent'; readonly filePath: string }
  | { readonly status: 'present'; readonly filePath: string; readonly integrity: string }

export interface ResolvedProjectForLock {
  readonly lock: ProjectLockSnapshot
  readonly profiles: readonly LoadedArtifact<TProfile>[]
  readonly projectRoot: string
  readonly resolution: TypeResolutionResult
}

export interface TypeSystemQueries {
  inspectProjectLock(request: InspectProjectLockRequest): Promise<ProjectLockTarget>
  loadProfile(request: LoadArtifactRequest): Promise<LoadedArtifactFile<TProfile>>
  loadTypePack(request: LoadArtifactRequest): Promise<LoadedArtifactFile<TTypePack>>
  resolveProjectForLock(request: ResolveProjectForLockRequest): Promise<ResolvedProjectForLock>
}

export type CreateProjectLockPersistenceResult =
  | { readonly status: 'created'; readonly filePath: string }
  | { readonly status: 'already-exists'; readonly filePath: string }

export type RefreshProjectLockPersistenceResult =
  | { readonly status: 'replaced'; readonly filePath: string }
  | { readonly status: 'unchanged'; readonly filePath: string }
  | { readonly status: 'not-found'; readonly filePath: string }
  | { readonly status: 'changed-concurrently'; readonly filePath: string }

export type InstallArtifactPersistenceResult =
  | { readonly status: 'installed'; readonly filePath: string }
  | { readonly status: 'already-exists'; readonly filePath: string }

export interface TypeSystemRepository {
  createProjectLock(request: {
    lock: ProjectTypeSystemLock
    projectRoot: string
  }): Promise<CreateProjectLockPersistenceResult>

  refreshProjectLock(request: {
    expectedIntegrity: string
    lock: ProjectTypeSystemLock
    projectRoot: string
  }): Promise<RefreshProjectLockPersistenceResult>

  installProfile(request: {
    profile: LoadedArtifactFile<TProfile>
    userPaths: UserTypeSystemPaths
  }): Promise<InstallArtifactPersistenceResult>

  installTypePack(request: {
    typePack: LoadedArtifactFile<TTypePack>
    userPaths: UserTypeSystemPaths
  }): Promise<InstallArtifactPersistenceResult>
}

export interface TypeSystemLifecycleDependencies {
  readonly queries: TypeSystemQueries
  readonly repository: TypeSystemRepository
}
