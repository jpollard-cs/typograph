/**
 * Repository interfaces barrel export
 */

export type {
  IGraphStateRepository,
  IGraphStateRepositoryFactory,
  IUndoRedoManager,
  GraphSnapshot,
  GraphMetadata as StateMetadata,
  RepositoryChange,
  ChangeOrigin,
  ChangeListener,
} from './IGraphStateRepository'

// Re-export the original document-level repository interface
export type { IGraphRepository } from './IGraphRepository'
