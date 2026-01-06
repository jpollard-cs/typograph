/**
 * Graph Document Repository Interface
 *
 * Document-level persistence interface for saving/loading entire graph documents.
 * Used by application use cases for document storage operations.
 *
 * Note: This is separate from IGraphStateRepository which handles granular
 * real-time state operations (CRUD on nodes/edges with undo/redo).
 */

import { GraphDocument } from '../models/GraphDocument'
import { DomainError } from '../shared/DomainError'
import { GraphId, UserId } from '../shared/EntityId'
import { Result } from '../shared/Result'

export interface IGraphRepository {
  /**
   * Save a graph document
   */
  save(doc: GraphDocument): Promise<Result<void, DomainError>>

  /**
   * Find a graph document by ID
   */
  findById(id: GraphId | string): Promise<Result<GraphDocument | null, DomainError>>

  /**
   * Find all documents owned by a user
   */
  findByUserId(userId: UserId | string): Promise<Result<GraphDocument[], DomainError>>

  /**
   * Delete a graph document
   */
  delete(id: GraphId | string): Promise<Result<void, DomainError>>

  /**
   * List recent documents
   */
  listRecent(limit: number): Promise<Result<GraphDocument[], DomainError>>
}
