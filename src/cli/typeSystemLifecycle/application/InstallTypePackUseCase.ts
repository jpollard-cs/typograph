import { failure, success, type UseCaseResult } from './result'

import type { TypeSystemLifecycleDependencies } from './ports'
import type { UserTypeSystemPaths } from '../../typeSystemFiles'

export interface InstallTypePackFailure {
  readonly code: 'type-pack-already-installed'
  readonly filePath: string
  readonly message: string
}

export interface InstallTypePackResult {
  readonly filePath: string
  readonly id: string
  readonly integrity: string
  readonly version: string
}

export class InstallTypePackUseCase {
  readonly #dependencies: TypeSystemLifecycleDependencies

  constructor(dependencies: TypeSystemLifecycleDependencies) {
    this.#dependencies = dependencies
  }

  async execute(request: {
    sourceFile: string
    userPaths: UserTypeSystemPaths
  }): Promise<UseCaseResult<InstallTypePackResult, InstallTypePackFailure>> {
    const typePack = await this.#dependencies.queries.loadTypePack({
      sourceFile: request.sourceFile,
    })
    const persisted = await this.#dependencies.repository.installTypePack({
      typePack,
      userPaths: request.userPaths,
    })
    if (persisted.status === 'already-exists') {
      return failure({
        code: 'type-pack-already-installed',
        filePath: persisted.filePath,
        message: `${typePack.artifact.id}@${typePack.artifact.version} is already installed; installation never replaces an existing artifact`,
      })
    }

    return success({
      filePath: persisted.filePath,
      id: typePack.artifact.id,
      integrity: typePack.integrity,
      version: typePack.artifact.version,
    })
  }
}
