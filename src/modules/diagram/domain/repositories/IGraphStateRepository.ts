/**
 * Graph State Repository Interface
 *
 * Technology-agnostic interface for real-time graph state management.
 * Handles granular CRUD operations on nodes/edges with support for:
 * - Undo/redo
 * - Change observation
 * - Batch operations
 *
 * Implementations may use CRDTs (Yjs), event sourcing, etc.
 * Domain layer doesn't know or care about the implementation.
 *
 * Note: This is separate from IGraphRepository which handles document-level
 * operations (save/load whole documents to storage).
 */

import { GraphDomainEvent } from '../events/GraphDomainEvent'

import type { TGraphDoc, TGraphNode, TGraphEdge } from '../../../../core/graphSchema'

// ============================================================================
// Repository State Types
// ============================================================================

export interface GraphSnapshot {
  nodes: Map<string, TGraphNode>
  edges: Map<string, TGraphEdge>
  events: GraphDomainEvent[]
}

export interface GraphMetadata {
  id: string
  title: string
  theme: string
  version: number
  configuration?: Record<string, unknown>
  typeDependencies?: TGraphDoc['typeDependencies']
  extensions?: TGraphDoc['extensions']
}

export interface SemanticLedgerSnapshot {
  metadata: GraphMetadata
  events: GraphDomainEvent[]
}

// ============================================================================
// Change Notification Types
// ============================================================================

export type ChangeOrigin = 'local' | 'remote' | 'undo' | 'redo'

export interface RepositoryChange {
  origin: ChangeOrigin
  affectedNodeIds: string[]
  affectedEdgeIds: string[]
  eventsChanged?: boolean
}

export type ChangeListener = (change: RepositoryChange) => void

// ============================================================================
// Undo/Redo Interface
// ============================================================================

export interface IUndoRedoManager {
  canUndo(): boolean
  canRedo(): boolean
  undo(): void
  redo(): void
  /** Mark a boundary (e.g., after paste) */
  markBoundary(): void
  /** Clear undo/redo history */
  clear(): void
}

// ============================================================================
// Repository Interface
// ============================================================================

export interface IGraphStateRepository {
  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  /**
   * Initialize the repository for a document
   * @param documentId - Unique document identifier
   * @returns Promise that resolves when ready
   */
  initialize(documentId: string): Promise<void>

  /**
   * Clean up resources. May return a Promise when IndexedDB persistence must
   * finish closing before the database can be deleted.
   */
  dispose(): void | Promise<void>

  // ---------------------------------------------------------------------------
  // Read Operations
  // ---------------------------------------------------------------------------

  /**
   * Get complete snapshot of current state
   */
  getSnapshot(): GraphSnapshot

  /**
   * Get document metadata
   */
  getMetadata(): GraphMetadata

  /**
   * Get a single node by ID
   */
  getNode(id: string): TGraphNode | undefined

  /**
   * Get a single edge by ID
   */
  getEdge(id: string): TGraphEdge | undefined

  /**
   * Check if a node exists
   */
  hasNode(id: string): boolean

  /**
   * Check if an edge exists
   */
  hasEdge(id: string): boolean

  // ---------------------------------------------------------------------------
  // Write Operations (all validated DTOs)
  // ---------------------------------------------------------------------------

  /**
   * Save a node (create or update)
   * @param node - Zod-validated node DTO
   */
  saveNode(node: TGraphNode): void

  /**
   * Remove a node by ID
   */
  removeNode(id: string): void

  /**
   * Save an edge (create or update)
   * @param edge - Zod-validated edge DTO
   */
  saveEdge(edge: TGraphEdge): void

  /**
   * Remove an edge by ID
   */
  removeEdge(id: string): void

  /**
   * Clear all repository data (nodes, edges, events, metadata)
   */
  clear(): void

  /**
   * Update document metadata
   */
  updateMetadata(patch: Partial<Omit<GraphMetadata, 'id' | 'version'>>): void

  // ---------------------------------------------------------------------------
  // Event Log Operations
  // ---------------------------------------------------------------------------

  /**
   * Save a domain event to the persistent log
   */
  saveEvent(event: GraphDomainEvent): void

  /**
   * kSave multiple events
   */
  saveEvents(events: GraphDomainEvent[]): void

  // ---------------------------------------------------------------------------
  // Batch Operations
  // ---------------------------------------------------------------------------

  /**
   * Execute multiple operations as an atomic batch.
   * All changes will be treated as a single undo step.
   * @param operations - Function containing repository operations
   */
  batch(operations: () => void): void

  // ---------------------------------------------------------------------------
  // Undo/Redo
  // ---------------------------------------------------------------------------

  /**
   * Get the undo/redo manager
   */
  getUndoRedoManager(): IUndoRedoManager

  // ---------------------------------------------------------------------------
  // Change Observation
  // ---------------------------------------------------------------------------

  /**
   * Subscribe to repository changes
   * @returns Unsubscribe function
   */
  onChange(listener: ChangeListener): () => void

  // ---------------------------------------------------------------------------
  // Export/Import
  // ---------------------------------------------------------------------------

  /**
   * Export state as portable JSON
   */
  exportJSON(): {
    metadata: GraphMetadata
    snapshot: { nodes: TGraphNode[]; edges: TGraphEdge[] }
  }

  /**
   * Export state as binary (for efficient storage)
   */
  exportBinary(): Uint8Array

  /**
   * Import state from binary
   */
  importBinary(data: Uint8Array): void

  /**
   * Export semantic ledger (canonical events + metadata)
   */
  exportSemanticLedgerJSON(): SemanticLedgerSnapshot

  /**
   * Import semantic ledger (canonical events + metadata)
   */
  importSemanticLedgerJSON(data: SemanticLedgerSnapshot): void
}

// ============================================================================
// Factory Interface
// ============================================================================

export interface IGraphStateRepositoryFactory {
  /**
   * Create a new repository instance
   * @param documentId - Unique document identifier
   */
  create(documentId: string): Promise<IGraphStateRepository>
}
