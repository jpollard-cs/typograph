import { failure, success, type UseCaseResult } from './result'
import { ProjectTypeSystemLock } from '../domain/ProjectTypeSystemLock'

import type { TypeSystemLifecycleDependencies } from './ports'
import type { TypeResolutionDiagnostic } from '../../../core/typeSystem/resolver'
import type { UserTypeSystemPaths } from '../../typeSystemFiles'

export type RefreshProjectLockFailure =
  | {
      readonly code: 'lock-not-found'
      readonly filePath: string
      readonly message: string
    }
  | {
      readonly code: 'lock-changed-concurrently'
      readonly filePath: string
      readonly message: string
    }
  | {
      readonly code: 'resolution-failed'
      readonly diagnostics: readonly TypeResolutionDiagnostic[]
      readonly message: string
    }

export interface RefreshProjectLockResult {
  readonly changed: boolean
  readonly filePath: string
  readonly profileCount: number
  readonly typePackCount: number
}

export class RefreshProjectLockUseCase {
  readonly #dependencies: TypeSystemLifecycleDependencies

  constructor(dependencies: TypeSystemLifecycleDependencies) {
    this.#dependencies = dependencies
  }

  async execute(request: {
    includeUserArtifacts: boolean
    startDirectory: string
    userPaths: UserTypeSystemPaths
  }): Promise<UseCaseResult<RefreshProjectLockResult, RefreshProjectLockFailure>> {
    const lockTarget = await this.#dependencies.queries.inspectProjectLock({
      startDirectory: request.startDirectory,
    })
    if (lockTarget.status === 'absent') {
      return failure({
        code: 'lock-not-found',
        filePath: lockTarget.filePath,
        message: 'No project lockfile exists; use the explicit create command first',
      })
    }

    const project = await this.#dependencies.queries.resolveProjectForLock(request)
    if (project.lock.status === 'absent') {
      return failure({
        code: 'lock-not-found',
        filePath: lockTarget.filePath,
        message: 'The project lockfile disappeared before it could be refreshed',
      })
    }
    if (!project.resolution.ok) {
      return failure({
        code: 'resolution-failed',
        diagnostics: project.resolution.diagnostics,
        message: 'The project lockfile was not changed because artifact resolution failed',
      })
    }

    const lock = ProjectTypeSystemLock.capture({
      profiles: project.profiles,
      typePacks: project.resolution.packs,
    })
    const persisted = await this.#dependencies.repository.refreshProjectLock({
      expectedIntegrity: project.lock.integrity,
      lock,
      projectRoot: project.projectRoot,
    })

    if (persisted.status === 'not-found') {
      return failure({
        code: 'lock-not-found',
        filePath: persisted.filePath,
        message: 'The project lockfile disappeared before it could be refreshed',
      })
    }
    if (persisted.status === 'changed-concurrently') {
      return failure({
        code: 'lock-changed-concurrently',
        filePath: persisted.filePath,
        message: 'The project lockfile changed while it was being refreshed; no update was written',
      })
    }

    return success({
      changed: persisted.status === 'replaced',
      filePath: persisted.filePath,
      profileCount: project.profiles.length,
      typePackCount: project.resolution.packs.length,
    })
  }
}
