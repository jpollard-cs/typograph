import { IndexeddbPersistence } from 'y-indexeddb'
import * as Y from 'yjs'

import type { TGraphDoc, TTheme } from '../../../../core/graphSchema'
import type { JsonObject } from '../../../../core/types/json'
import type { EdgeStyle } from '../../domain/models/Edge'
import type { GraphConfiguration } from '../../domain/models/GraphDocument'

// ============================================================================
// Yjs Data Types - Plain objects stored in Yjs Y.Maps
// ============================================================================

export interface YjsNodeData {
  id: string
  type: string
  label: string
  position: { x: number; y: number }
  parentId?: string
  data: JsonObject
}

export interface YjsEdgeData {
  id: string
  source: string
  target: string
  label?: string
  style?: EdgeStyle
  data?: JsonObject
}

export interface YjsMetadata {
  id: string
  title: string
  theme: TTheme
  configuration?: GraphConfiguration
  typeDependencies?: TGraphDoc['typeDependencies']
  extensions?: TGraphDoc['extensions']
  createdAt: string
  updatedAt: string
}

// ============================================================================
// Condensation Configuration for Undo/Redo
// ============================================================================

export interface CondensationConfig {
  /** Time window for batching changes (default: 60000ms = 1 minute) */
  windowMs: number
  /** Character threshold to detect paste vs typing (default: 2) */
  singleCharThreshold: number
}

const DEFAULT_CONDENSATION: CondensationConfig = {
  windowMs: 60000,
  singleCharThreshold: 2,
}

// ============================================================================
// Event Types for Observers
// ============================================================================

export type YjsChangeType = 'add' | 'update' | 'delete'

export interface YjsNodeChange {
  type: YjsChangeType
  nodeId: string
  node?: YjsNodeData
}

export interface YjsEdgeChange {
  type: YjsChangeType
  edgeId: string
  edge?: YjsEdgeData
}

export type YjsNodesChangeCallback = (changes: YjsNodeChange[]) => void
export type YjsEdgesChangeCallback = (changes: YjsEdgeChange[]) => void
export type YjsMetaChangeCallback = (meta: Partial<YjsMetadata>) => void

// ============================================================================
// YjsGraphDocument - Core Yjs wrapper for collaborative graph editing
// ============================================================================

export class YjsGraphDocument {
  readonly ydoc: Y.Doc
  readonly nodes: Y.Map<YjsNodeData>
  readonly edges: Y.Map<YjsEdgeData>
  readonly meta: Y.Map<unknown>

  private persistence?: IndexeddbPersistence
  private undoManager?: Y.UndoManager
  private readonly condensationConfig: CondensationConfig
  private readonly userId: string

  // Callbacks for observers
  private nodeObservers: Set<YjsNodesChangeCallback> = new Set()
  private edgeObservers: Set<YjsEdgesChangeCallback> = new Set()
  private metaObservers: Set<YjsMetaChangeCallback> = new Set()

  constructor(
    docId: string,
    options: {
      userId?: string
      condensation?: Partial<CondensationConfig>
      enablePersistence?: boolean
    } = {}
  ) {
    this.ydoc = new Y.Doc()
    this.nodes = this.ydoc.getMap('nodes')
    this.edges = this.ydoc.getMap('edges')
    this.meta = this.ydoc.getMap('meta')
    this.userId = options.userId ?? 'anonymous'
    this.condensationConfig = {
      ...DEFAULT_CONDENSATION,
      ...options.condensation,
    }

    // Setup local persistence (offline support)
    if (options.enablePersistence !== false) {
      this.persistence = new IndexeddbPersistence(docId, this.ydoc)
    }

    // Setup undo manager with user tracking
    this.setupUndoManager()

    // Setup change observers
    this.setupObservers()
  }

  // ============================================================================
  // Undo/Redo with User Tracking and Condensation
  // ============================================================================

  private setupUndoManager(): void {
    this.undoManager = new Y.UndoManager([this.nodes, this.edges], {
      trackedOrigins: new Set([this.userId]),
      captureTimeout: this.condensationConfig.windowMs,
    })

    // Paste detection: large changes bypass condensation
    this.ydoc.on('beforeTransaction', (tr: Y.Transaction) => {
      if (this.isLargeChange(tr)) {
        this.undoManager?.stopCapturing()
      }
    })
  }

  private isLargeChange(transaction: Y.Transaction): boolean {
    // Detect paste by checking if multiple items are added at once
    // This is a heuristic - paste operations typically add many items
    let itemCount = 0
    transaction.changed.forEach((keys) => {
      itemCount += keys.size
    })
    return itemCount > this.condensationConfig.singleCharThreshold
  }

  /**
   * Check if undo is available
   */
  canUndo(): boolean {
    return this.undoManager?.canUndo() ?? false
  }

  /**
   * Check if redo is available
   */
  canRedo(): boolean {
    return this.undoManager?.canRedo() ?? false
  }

  /**
   * Undo the last change made by this user
   */
  undo(): void {
    this.undoManager?.undo()
  }

  /**
   * Redo the last undone change
   */
  redo(): void {
    this.undoManager?.redo()
  }

  /**
   * Force a new undo stack item (e.g., before a paste operation)
   */
  stopCapturing(): void {
    this.undoManager?.stopCapturing()
  }

  // ============================================================================
  // Transaction Support
  // ============================================================================

  /**
   * Execute multiple changes as a single transaction (single undo step)
   */
  transact<T>(fn: () => T): T {
    return this.ydoc.transact(fn, this.userId)
  }

  // ============================================================================
  // Node Operations
  // ============================================================================

  getNode(id: string): YjsNodeData | undefined {
    return this.nodes.get(id)
  }

  getAllNodes(): Map<string, YjsNodeData> {
    const result = new Map<string, YjsNodeData>()
    this.nodes.forEach((value, key) => {
      result.set(key, value)
    })
    return result
  }

  setNode(id: string, data: YjsNodeData): void {
    this.ydoc.transact(() => {
      this.nodes.set(id, data)
    }, this.userId)
  }

  updateNode(id: string, patch: Partial<YjsNodeData>): void {
    const existing = this.nodes.get(id)
    if (!existing) return

    this.ydoc.transact(() => {
      this.nodes.set(id, { ...existing, ...patch })
    }, this.userId)
  }

  deleteNode(id: string): void {
    this.ydoc.transact(() => {
      this.nodes.delete(id)
      // Also remove connected edges
      this.edges.forEach((edge, edgeId) => {
        if (edge.source === id || edge.target === id) {
          this.edges.delete(edgeId)
        }
      })
    }, this.userId)
  }

  // ============================================================================
  // Edge Operations
  // ============================================================================

  getEdge(id: string): YjsEdgeData | undefined {
    return this.edges.get(id)
  }

  getAllEdges(): Map<string, YjsEdgeData> {
    const result = new Map<string, YjsEdgeData>()
    this.edges.forEach((value, key) => {
      result.set(key, value)
    })
    return result
  }

  setEdge(id: string, data: YjsEdgeData): void {
    this.ydoc.transact(() => {
      this.edges.set(id, data)
    }, this.userId)
  }

  updateEdge(id: string, patch: Partial<YjsEdgeData>): void {
    const existing = this.edges.get(id)
    if (!existing) return

    this.ydoc.transact(() => {
      this.edges.set(id, { ...existing, ...patch })
    }, this.userId)
  }

  deleteEdge(id: string): void {
    this.ydoc.transact(() => {
      this.edges.delete(id)
    }, this.userId)
  }

  // ============================================================================
  // Metadata Operations
  // ============================================================================

  getMeta<K extends keyof YjsMetadata>(key: K): YjsMetadata[K] | undefined {
    return this.meta.get(key) as YjsMetadata[K] | undefined
  }

  setMeta<K extends keyof YjsMetadata>(key: K, value: YjsMetadata[K]): void {
    this.ydoc.transact(() => {
      this.meta.set(key, value)
    }, this.userId)
  }

  // ============================================================================
  // Observers
  // ============================================================================

  private setupObservers(): void {
    this.nodes.observe((event) => {
      const changes: YjsNodeChange[] = []

      event.changes.keys.forEach((change, key) => {
        switch (change.action) {
          case 'add':
            changes.push({ type: 'add', nodeId: key, node: this.nodes.get(key) })
            break
          case 'update':
            changes.push({ type: 'update', nodeId: key, node: this.nodes.get(key) })
            break
          case 'delete':
            changes.push({ type: 'delete', nodeId: key })
            break
        }
      })

      this.nodeObservers.forEach((cb) => cb(changes))
    })

    this.edges.observe((event) => {
      const changes: YjsEdgeChange[] = []

      event.changes.keys.forEach((change, key) => {
        switch (change.action) {
          case 'add':
            changes.push({ type: 'add', edgeId: key, edge: this.edges.get(key) })
            break
          case 'update':
            changes.push({ type: 'update', edgeId: key, edge: this.edges.get(key) })
            break
          case 'delete':
            changes.push({ type: 'delete', edgeId: key })
            break
        }
      })

      this.edgeObservers.forEach((cb) => cb(changes))
    })

    this.meta.observe((event) => {
      const changes: Partial<YjsMetadata> = {}

      event.changes.keys.forEach((_, key) => {
        ;(changes as Record<string, unknown>)[key] = this.meta.get(key)
      })

      this.metaObservers.forEach((cb) => cb(changes))
    })
  }

  onNodesChange(callback: YjsNodesChangeCallback): () => void {
    this.nodeObservers.add(callback)
    return () => this.nodeObservers.delete(callback)
  }

  onEdgesChange(callback: YjsEdgesChangeCallback): () => void {
    this.edgeObservers.add(callback)
    return () => this.edgeObservers.delete(callback)
  }

  onMetaChange(callback: YjsMetaChangeCallback): () => void {
    this.metaObservers.add(callback)
    return () => this.metaObservers.delete(callback)
  }

  // ============================================================================
  // Persistence & Export
  // ============================================================================

  /**
   * Wait for IndexedDB persistence to sync
   */
  async whenSynced(): Promise<void> {
    if (this.persistence) {
      await this.persistence.whenSynced
    }
  }

  /**
   * Export Yjs state as binary (efficient for network/storage)
   */
  exportBinary(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc)
  }

  /**
   * Export graph state as JSON
   */
  exportJSON(): {
    nodes: Record<string, YjsNodeData>
    edges: Record<string, YjsEdgeData>
    meta: Record<string, unknown>
  } {
    const nodes: Record<string, YjsNodeData> = {}
    const edges: Record<string, YjsEdgeData> = {}
    const meta: Record<string, unknown> = {}

    this.nodes.forEach((value, key) => {
      nodes[key] = value
    })
    this.edges.forEach((value, key) => {
      edges[key] = value
    })
    this.meta.forEach((value, key) => {
      meta[key] = value
    })

    return { nodes, edges, meta }
  }

  /**
   * Import state from binary update
   */
  importBinary(update: Uint8Array): void {
    Y.applyUpdate(this.ydoc, update)
  }

  /**
   * Import state from JSON (for migration)
   */
  importJSON(data: {
    nodes?: Record<string, YjsNodeData>
    edges?: Record<string, YjsEdgeData>
    meta?: Record<string, unknown>
  }): void {
    this.ydoc.transact(() => {
      if (data.nodes) {
        Object.entries(data.nodes).forEach(([id, node]) => {
          this.nodes.set(id, node)
        })
      }
      if (data.edges) {
        Object.entries(data.edges).forEach(([id, edge]) => {
          this.edges.set(id, edge)
        })
      }
      if (data.meta) {
        Object.entries(data.meta).forEach(([key, value]) => {
          this.meta.set(key, value)
        })
      }
    }, this.userId)
  }

  /**
   * Clear all data
   */
  clear(): void {
    this.ydoc.transact(() => {
      this.nodes.clear()
      this.edges.clear()
      // Keep meta (title, etc.)
    }, this.userId)
  }

  /**
   * Destroy the document and cleanup resources
   */
  destroy(): void {
    void this.persistence?.destroy()
    this.undoManager?.destroy()
    this.ydoc.destroy()
    this.nodeObservers.clear()
    this.edgeObservers.clear()
    this.metaObservers.clear()
  }
}
