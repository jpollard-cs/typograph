/**
 * Yjs implementation of ICollaborativeDocument.
 * Handles CRDT-based state management with offline-first IndexedDB persistence.
 */

import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

import type {
  ICollaborativeDocument,
  IUndoManager,
  ICollaborativeDocumentFactory,
  UndoManagerConfig,
  GraphState,
  GraphMetadata,
  StateChange,
  NodeChange,
  EdgeChange,
} from '../../domain/collaboration/CollaborativeDocument'
import type { EdgeDTO } from '../../domain/collaboration/CollaborativeDocument'
import type { NodeDTO } from '../../domain/models/Node'

// ============================================================================
// Yjs UndoManager Adapter
// ============================================================================

class YjsUndoManagerAdapter implements IUndoManager {
  constructor(private readonly undoManager: Y.UndoManager) {}

  canUndo(): boolean {
    return this.undoManager.canUndo()
  }

  canRedo(): boolean {
    return this.undoManager.canRedo()
  }

  undo(): void {
    this.undoManager.undo()
  }

  redo(): void {
    this.undoManager.redo()
  }

  stopCapturing(): void {
    this.undoManager.stopCapturing()
  }

  clear(): void {
    this.undoManager.clear()
  }
}

// ============================================================================
// Yjs Collaborative Document Implementation
// ============================================================================

const DEFAULT_UNDO_CONFIG: UndoManagerConfig = {
  userId: 'local',
  captureTimeoutMs: 500, // Half second for undo grouping
}

export class YjsCollaborativeDocument implements ICollaborativeDocument {
  private readonly ydoc: Y.Doc
  private readonly yNodes: Y.Map<NodeDTO>
  private readonly yEdges: Y.Map<EdgeDTO>
  private readonly yMeta: Y.Map<unknown>
  private readonly undoManagerAdapter: YjsUndoManagerAdapter
  private readonly yUndoManager: Y.UndoManager
  private readonly persistence?: IndexeddbPersistence
  private readonly changeCallbacks: Set<(change: StateChange) => void> = new Set()
  private readonly userId: string

  private constructor(
    docId: string,
    config: UndoManagerConfig = DEFAULT_UNDO_CONFIG,
    enablePersistence: boolean = true
  ) {
    this.userId = config.userId
    this.ydoc = new Y.Doc()

    // Initialize Yjs shared types
    this.yNodes = this.ydoc.getMap<NodeDTO>('nodes')
    this.yEdges = this.ydoc.getMap<EdgeDTO>('edges')
    this.yMeta = this.ydoc.getMap<unknown>('meta')

    // Set up UndoManager with user tracking
    this.yUndoManager = new Y.UndoManager([this.yNodes, this.yEdges], {
      trackedOrigins: new Set([this.userId]),
      captureTimeout: config.captureTimeoutMs,
    })
    this.undoManagerAdapter = new YjsUndoManagerAdapter(this.yUndoManager)

    // Set up local persistence (offline support)
    if (enablePersistence) {
      this.persistence = new IndexeddbPersistence(docId, this.ydoc)
    }

    // Set up change observation
    this.setupObservers()
  }

  /**
   * Create a new collaborative document
   */
  static async create(
    docId: string,
    config?: UndoManagerConfig,
    enablePersistence: boolean = true
  ): Promise<YjsCollaborativeDocument> {
    const doc = new YjsCollaborativeDocument(docId, config, enablePersistence)

    // Wait for IndexedDB to sync existing data
    if (doc.persistence) {
      await doc.persistence.whenSynced
    }

    return doc
  }

  /**
   * Create from existing state (migration path)
   */
  static async createFromState(
    docId: string,
    state: GraphState,
    config?: UndoManagerConfig,
    enablePersistence: boolean = true
  ): Promise<YjsCollaborativeDocument> {
    const doc = new YjsCollaborativeDocument(docId, config, enablePersistence)

    // Wait for IndexedDB sync first
    if (doc.persistence) {
      await doc.persistence.whenSynced
    }

    // Only populate if empty (don't overwrite existing data)
    if (doc.yNodes.size === 0 && doc.yEdges.size === 0) {
      doc.ydoc.transact(() => {
        // Import nodes
        for (const [id, node] of state.nodes) {
          doc.yNodes.set(id, node)
        }
        // Import edges
        for (const [id, edge] of state.edges) {
          doc.yEdges.set(id, edge)
        }
        // Import metadata
        doc.yMeta.set('title', state.meta.title)
        doc.yMeta.set('theme', state.meta.theme)
        if (state.meta.configuration !== undefined) {
          doc.yMeta.set('configuration', state.meta.configuration)
        }
        if (state.meta.typeDependencies !== undefined) {
          doc.yMeta.set('typeDependencies', state.meta.typeDependencies)
        }
        if (state.meta.extensions !== undefined) {
          doc.yMeta.set('extensions', state.meta.extensions)
        }
      }, 'migration')

      // Clear undo stack after migration (don't let users undo the import)
      doc.yUndoManager.clear()
    }

    return doc
  }

  // ===========================================================================
  // Observers
  // ===========================================================================

  private setupObservers(): void {
    this.yNodes.observe((event) => {
      const changes: NodeChange[] = []

      event.changes.keys.forEach((change, key) => {
        if (change.action === 'add') {
          changes.push({ type: 'add', nodeId: key, node: this.yNodes.get(key) })
        } else if (change.action === 'update') {
          changes.push({ type: 'update', nodeId: key, node: this.yNodes.get(key) })
        } else if (change.action === 'delete') {
          changes.push({ type: 'delete', nodeId: key })
        }
      })

      if (changes.length > 0) {
        this.notifyChange({ nodes: changes, edges: [], origin: this.getOrigin(event.transaction) })
      }
    })

    this.yEdges.observe((event) => {
      const changes: EdgeChange[] = []

      event.changes.keys.forEach((change, key) => {
        if (change.action === 'add') {
          changes.push({ type: 'add', edgeId: key, edge: this.yEdges.get(key) })
        } else if (change.action === 'update') {
          changes.push({ type: 'update', edgeId: key, edge: this.yEdges.get(key) })
        } else if (change.action === 'delete') {
          changes.push({ type: 'delete', edgeId: key })
        }
      })

      if (changes.length > 0) {
        this.notifyChange({ nodes: [], edges: changes, origin: this.getOrigin(event.transaction) })
      }
    })
  }

  private getOrigin(transaction: Y.Transaction): string {
    if (transaction.origin === null || transaction.origin === undefined) {
      return 'local'
    }
    return String(transaction.origin)
  }

  private notifyChange(change: StateChange): void {
    for (const callback of this.changeCallbacks) {
      try {
        callback(change)
      } catch (error) {
        console.error('Error in change callback:', error)
      }
    }
  }

  // ===========================================================================
  // State Access
  // ===========================================================================

  getState(): GraphState {
    const nodes = new Map<string, NodeDTO>()
    const edges = new Map<string, EdgeDTO>()

    this.yNodes.forEach((node, id) => nodes.set(id, { ...node }))
    this.yEdges.forEach((edge, id) => edges.set(id, { ...edge }))

    return {
      nodes,
      edges,
      meta: {
        title: (this.yMeta.get('title') as string) || 'Untitled',
        theme: (this.yMeta.get('theme') as 'light' | 'dark') || 'light',
        configuration: this.yMeta.get('configuration') as Record<string, unknown> | undefined,
        typeDependencies: this.yMeta.get('typeDependencies') as GraphMetadata['typeDependencies'],
        extensions: this.yMeta.get('extensions') as GraphMetadata['extensions'],
      },
    }
  }

  getNode(id: string): NodeDTO | undefined {
    const node = this.yNodes.get(id)
    return node ? { ...node } : undefined
  }

  getEdge(id: string): EdgeDTO | undefined {
    const edge = this.yEdges.get(id)
    return edge ? { ...edge } : undefined
  }

  // ===========================================================================
  // Mutations
  // ===========================================================================

  addNode(node: NodeDTO): void {
    this.ydoc.transact(() => {
      this.yNodes.set(node.id, node)
    }, this.userId)
  }

  updateNode(id: string, patch: Partial<Omit<NodeDTO, 'id'>>): void {
    this.ydoc.transact(() => {
      const existing = this.yNodes.get(id)
      if (existing) {
        this.yNodes.set(id, { ...existing, ...patch, id })
      }
    }, this.userId)
  }

  removeNode(id: string): void {
    this.ydoc.transact(() => {
      this.yNodes.delete(id)
    }, this.userId)
  }

  moveNode(id: string, position: { x: number; y: number }): void {
    this.ydoc.transact(() => {
      const existing = this.yNodes.get(id)
      if (existing) {
        this.yNodes.set(id, { ...existing, position })
      }
    }, this.userId)
  }

  addEdge(edge: EdgeDTO): void {
    this.ydoc.transact(() => {
      this.yEdges.set(edge.id, edge)
    }, this.userId)
  }

  updateEdge(id: string, patch: Partial<Omit<EdgeDTO, 'id' | 'source' | 'target'>>): void {
    this.ydoc.transact(() => {
      const existing = this.yEdges.get(id)
      if (existing) {
        this.yEdges.set(id, { ...existing, ...patch })
      }
    }, this.userId)
  }

  removeEdge(id: string): void {
    this.ydoc.transact(() => {
      this.yEdges.delete(id)
    }, this.userId)
  }

  updateMetadata(patch: Partial<GraphMetadata>): void {
    this.ydoc.transact(() => {
      if (patch.title !== undefined) this.yMeta.set('title', patch.title)
      if (patch.theme !== undefined) this.yMeta.set('theme', patch.theme)
      if (patch.configuration !== undefined) this.yMeta.set('configuration', patch.configuration)
      if (patch.typeDependencies !== undefined) {
        this.yMeta.set('typeDependencies', patch.typeDependencies)
      }
      if (patch.extensions !== undefined) {
        this.yMeta.set('extensions', patch.extensions)
      }
    }, this.userId)
  }

  // ===========================================================================
  // Transactions
  // ===========================================================================

  transact(fn: () => void, origin?: string): void {
    this.ydoc.transact(fn, origin ?? this.userId)
  }

  // ===========================================================================
  // Observation
  // ===========================================================================

  onChange(callback: (change: StateChange) => void): () => void {
    this.changeCallbacks.add(callback)
    return () => {
      this.changeCallbacks.delete(callback)
    }
  }

  // ===========================================================================
  // Undo/Redo
  // ===========================================================================

  getUndoManager(): IUndoManager {
    return this.undoManagerAdapter
  }

  // ===========================================================================
  // Persistence / Export
  // ===========================================================================

  exportBinary(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc)
  }

  exportJSON(): { nodes: NodeDTO[]; edges: EdgeDTO[]; meta: GraphMetadata } {
    const state = this.getState()
    return {
      nodes: Array.from(state.nodes.values()),
      edges: Array.from(state.edges.values()),
      meta: state.meta,
    }
  }

  importBinary(data: Uint8Array): void {
    Y.applyUpdate(this.ydoc, data)
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  destroy(): void {
    this.changeCallbacks.clear()
    this.yUndoManager.destroy()
    void this.persistence?.destroy()
    this.ydoc.destroy()
  }

  // ===========================================================================
  // Advanced: Access to Yjs doc for sync providers
  // ===========================================================================

  /** @internal For use by sync providers (WebSocket, WebRTC) */
  get _ydoc(): Y.Doc {
    return this.ydoc
  }
}

// ============================================================================
// Factory Implementation
// ============================================================================

export class YjsCollaborativeDocumentFactory implements ICollaborativeDocumentFactory {
  constructor(private readonly enablePersistence: boolean = true) {}

  async create(docId: string, config?: UndoManagerConfig): Promise<ICollaborativeDocument> {
    return YjsCollaborativeDocument.create(docId, config, this.enablePersistence)
  }

  async createFromState(
    docId: string,
    state: GraphState,
    config?: UndoManagerConfig
  ): Promise<ICollaborativeDocument> {
    return YjsCollaborativeDocument.createFromState(docId, state, config, this.enablePersistence)
  }
}
