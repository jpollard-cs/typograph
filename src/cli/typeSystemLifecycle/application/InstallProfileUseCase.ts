import { failure, success, type UseCaseResult } from './result'

import type { TypeSystemLifecycleDependencies } from './ports'
import type { UserTypeSystemPaths } from '../../typeSystemFiles'

export interface InstallProfileFailure {
  readonly code: 'profile-already-installed'
  readonly filePath: string
  readonly message: string
}

export interface InstallProfileResult {
  readonly filePath: string
  readonly id: string
  readonly integrity: string
  readonly version: string
}

export class InstallProfileUseCase {
  readonly #dependencies: TypeSystemLifecycleDependencies

  constructor(dependencies: TypeSystemLifecycleDependencies) {
    this.#dependencies = dependencies
  }

  async execute(request: {
    sourceFile: string
    userPaths: UserTypeSystemPaths
  }): Promise<UseCaseResult<InstallProfileResult, InstallProfileFailure>> {
    const profile = await this.#dependencies.queries.loadProfile({
      sourceFile: request.sourceFile,
    })
    const persisted = await this.#dependencies.repository.installProfile({
      profile,
      userPaths: request.userPaths,
    })
    if (persisted.status === 'already-exists') {
      return failure({
        code: 'profile-already-installed',
        filePath: persisted.filePath,
        message: `${profile.artifact.id}@${profile.artifact.version} is already installed; installation never replaces an existing artifact`,
      })
    }

    return success({
      filePath: persisted.filePath,
      id: profile.artifact.id,
      integrity: profile.integrity,
      version: profile.artifact.version,
    })
  }
}
