import { CreateProjectLockUseCase } from './application/CreateProjectLockUseCase'
import { InstallProfileUseCase } from './application/InstallProfileUseCase'
import { InstallTypePackUseCase } from './application/InstallTypePackUseCase'
import { RefreshProjectLockUseCase } from './application/RefreshProjectLockUseCase'
import { FileSystemTypeSystemQueries } from './infrastructure/FileSystemTypeSystemQueries'
import { FileSystemTypeSystemRepository } from './infrastructure/FileSystemTypeSystemRepository'

import type { TypeSystemLifecycleDependencies } from './application/ports'

export interface TypeSystemLifecycleUseCases {
  readonly createProjectLock: CreateProjectLockUseCase
  readonly installProfile: InstallProfileUseCase
  readonly installTypePack: InstallTypePackUseCase
  readonly refreshProjectLock: RefreshProjectLockUseCase
}

export function createTypeSystemLifecycleUseCases(
  dependencies: TypeSystemLifecycleDependencies = {
    queries: new FileSystemTypeSystemQueries(),
    repository: new FileSystemTypeSystemRepository(),
  }
): TypeSystemLifecycleUseCases {
  return {
    createProjectLock: new CreateProjectLockUseCase(dependencies),
    installProfile: new InstallProfileUseCase(dependencies),
    installTypePack: new InstallTypePackUseCase(dependencies),
    refreshProjectLock: new RefreshProjectLockUseCase(dependencies),
  }
}

export type { TypeSystemLifecycleDependencies } from './application/ports'
