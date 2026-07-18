import { LockfileSchema, type TLockfile, type TProfile } from '../../../core/typeSystem/schemas'

import type { ResolvedTypePack } from '../../../core/typeSystem/resolver'
import type { LoadedArtifact } from '../../typeSystemFiles'

export type CompleteTypeSystemLock = Omit<TLockfile, 'profiles' | 'typePacks'> & {
  profiles: NonNullable<TLockfile['profiles']>
  typePacks: NonNullable<TLockfile['typePacks']>
}

export class ProjectTypeSystemLock {
  readonly #value: CompleteTypeSystemLock

  private constructor(value: CompleteTypeSystemLock) {
    this.#value = value
  }

  static capture(request: {
    profiles: readonly LoadedArtifact<TProfile>[]
    typePacks: readonly ResolvedTypePack[]
  }): ProjectTypeSystemLock {
    const value = {
      kind: 'typograph.lock',
      schemaVersion: '1.0.0',
      profiles: request.profiles
        .map(({ artifact, integrity, source }) => ({
          id: artifact.id,
          integrity,
          source,
          version: artifact.version,
        }))
        .sort((left, right) => left.id.localeCompare(right.id)),
      typePacks: request.typePacks
        .map(({ integrity, pack, source }) => ({
          id: pack.id,
          integrity,
          source,
          version: pack.version,
        }))
        .sort((left, right) => left.id.localeCompare(right.id)),
    } satisfies CompleteTypeSystemLock

    LockfileSchema.parse(value)

    return new ProjectTypeSystemLock(value)
  }

  toDTO(): CompleteTypeSystemLock {
    return structuredClone(this.#value)
  }
}
