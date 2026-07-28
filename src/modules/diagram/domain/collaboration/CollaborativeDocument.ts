/**
 * Technology-agnostic interface for collaborative document state.
 * Implementations: YjsCollaborativeDocument, (future: Automerge, etc.)
 */

import type { TGraphDoc } from '../../../../core/graphSchema'
import type { EdgeStyle } from '../models/Edge'
import type { NodeDTO } from '../models/Node'

// ============================================================================
// Core State Types (domain-owned, implementation-agnostic)
// ============================================================================

export interface EdgeDTO {
  id: string
  source: string
  target: string
  label?: string
  style?: EdgeStyle
  data?: Record<string, unknown>
}

/** Theme options matching TTheme from graphSchema */
export type GraphTheme =
  'light' | 'dark' | 'neutral' | 'blueprint' | 'pastel' | 'tron' | 'tron-music'

export interface GraphMetadata {
  title: string
  theme: GraphTheme
  configuration?: Record<string, unknown>
  typeDependencies?: TGraphDoc['typeDependencies']
  extensions?: TGraphDoc['extensions']
}

export interface GraphState {
  nodes: Map<string, NodeDTO>
  edges: Map<string, EdgeDTO>
  meta: GraphMetadata
}

// ============================================================================
// Change Events (for observers)
// ============================================================================

export type ChangeType = 'add' | 'update' | 'delete'

export interface NodeChange {
  type: ChangeType
  nodeId: string
  node?: NodeDTO // Present for add/update
}

export interface EdgeChange {
  type: ChangeType
  edgeId: string
  edge?: EdgeDTO // Present for add/update
}

export interface StateChange {
  nodes: NodeChange[]
  edges: EdgeChange[]
  origin: string // userId or 'local'
}

// ============================================================================
// Undo/Redo Interface
// ============================================================================

export interface UndoManagerConfig {
  /** User ID for tracking origins */
  userId: string
  /** Time window for condensing changes (ms) */
  captureTimeoutMs: number
}

export interface IUndoManager {
  canUndo(): boolean
  canRedo(): boolean
  undo(): void
  redo(): void
  /** Stop current capture window (e.g., after paste) */
  stopCapturing(): void
  /** Clear undo/redo stacks */
  clear(): void
}

// ============================================================================
// Collaborative Document Interface
// ============================================================================

export interface ICollaborativeDocument {
  // --- State Access ---
  getState(): GraphState
  getNode(id: string): NodeDTO | undefined
  getEdge(id: string): EdgeDTO | undefined

  // --- Mutations ---
  addNode(node: NodeDTO): void
  updateNode(id: string, patch: Partial<Omit<NodeDTO, 'id'>>): void
  removeNode(id: string): void
  moveNode(id: string, position: { x: number; y: number }): void

  addEdge(edge: EdgeDTO): void
  updateEdge(id: string, patch: Partial<Omit<EdgeDTO, 'id' | 'source' | 'target'>>): void
  removeEdge(id: string): void

  updateMetadata(patch: Partial<GraphMetadata>): void

  // --- Transactions ---
  /** Batch multiple mutations into a single undo step */
  transact(fn: () => void, origin?: string): void

  // --- Observation ---
  onChange(callback: (change: StateChange) => void): () => void

  // --- Undo/Redo ---
  getUndoManager(): IUndoManager

  // --- Persistence ---
  /** Export as binary (efficient for storage) */
  exportBinary(): Uint8Array
  /** Export as JSON (human-readable, for HTML export) */
  exportJSON(): { nodes: NodeDTO[]; edges: EdgeDTO[]; meta: GraphMetadata }
  /** Import from binary */
  importBinary(data: Uint8Array): void

  // --- Lifecycle ---
  destroy(): void
}

// ============================================================================
// Factory Interface (for dependency injection)
// ============================================================================

export interface ICollaborativeDocumentFactory {
  create(docId: string, config?: UndoManagerConfig): Promise<ICollaborativeDocument>
  createFromState(
    docId: string,
    state: GraphState,
    config?: UndoManagerConfig
  ): Promise<ICollaborativeDocument>
}
