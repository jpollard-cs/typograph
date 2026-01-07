import { EntityId } from './EntityId'

/**
 * Marker interface for entities.
 * Entities are defined by their identity, not their attributes.
 */
export interface IEntity<TId extends EntityId> {
  readonly id: TId
  equals(other: IEntity<TId>): boolean
}

/**
 * Base abstract class for Entities.
 * Provides standard implementation of identity equality.
 */
export abstract class Entity<TId extends EntityId> implements IEntity<TId> {
  constructor(protected readonly _id: TId) {}

  get id(): TId {
    return this._id
  }

  public equals(other: IEntity<TId>): boolean {
    if (other === null || other === undefined) {
      return false
    }
    if (!(other instanceof Entity)) {
      return false
    }
    // Type guard: ensure other.id is an EntityId with equals method
    const otherId = other.id as { equals?: (id: TId) => boolean }
    if (!otherId.equals || typeof otherId.equals !== 'function') {
      return false
    }
    return this._id.equals(other.id as TId)
  }
}
