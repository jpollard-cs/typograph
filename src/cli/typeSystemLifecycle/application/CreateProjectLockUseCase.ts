import { failure, success, type UseCaseResult } from './result'
import { ProjectTypeSystemLock } from '../domain/ProjectTypeSystemLock'

import type { TypeSystemLifecycleDependencies } from './ports'
import type { TypeResolutionDiagnostic } from '../../../core/typeSystem/resolver'
import type { UserTypeSystemPaths } from '../../typeSystemFiles'

export type CreateProjectLockFailure =
  | {
      readonly code: 'lock-already-exists'
      readonly filePath: string
      readonly message: string
    }
  | {
      readonly code: 'resolution-failed'
      readonly diagnostics: readonly TypeResolutionDiagnostic[]
      readonly message: string
    }

export interface CreateProjectLockResult {
  readonly filePath: string
  readonly profileCount: number
  readonly typePackCount: number
}

export class CreateProjectLockUseCase {
  readonly #dependencies: TypeSystemLifecycleDependencies

  constructor(dependencies: TypeSystemLifecycleDependencies) {
    this.#dependencies = dependencies
  }

  async execute(request: {
    includeUserArtifacts: boolean
    startDirectory: string
    userPaths: UserTypeSystemPaths
  }): Promise<UseCaseResult<CreateProjectLockResult, CreateProjectLockFailure>> {
    const lockTarget = await this.#dependencies.queries.inspectProjectLock({
      startDirectory: request.startDirectory,
    })
    if (lockTarget.status === 'present') {
      return failure({
        code: 'lock-already-exists',
        filePath: lockTarget.filePath,
        message: 'A project lockfile already exists; use the explicit refresh command',
      })
    }

    const project = await this.#dependencies.queries.resolveProjectForLock(request)
    if (project.lock.status === 'present') {
      return failure({
        code: 'lock-already-exists',
        filePath: project.lock.filePath,
        message: 'A project lockfile already exists; use the explicit refresh command',
      })
    }
    if (!project.resolution.ok) {
      return failure({
        code: 'resolution-failed',
        diagnostics: project.resolution.diagnostics,
        message: 'The project type system cannot be locked until every artifact resolves',
      })
    }

    const lock = ProjectTypeSystemLock.capture({
      profiles: project.profiles,
      typePacks: project.resolution.packs,
    })
    const persisted = await this.#dependencies.repository.createProjectLock({
      lock,
      projectRoot: project.projectRoot,
    })
    if (persisted.status === 'already-exists') {
      return failure({
        code: 'lock-already-exists',
        filePath: persisted.filePath,
        message: 'The project lockfile was created by another process; run refresh deliberately',
      })
    }

    return success({
      filePath: persisted.filePath,
      profileCount: project.profiles.length,
      typePackCount: project.resolution.packs.length,
    })
  }
}
