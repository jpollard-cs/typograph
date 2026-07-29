/**
 * Yjs-backed Graph Repository
 *
 * Implements IGraphRepository using Yjs CRDTs for:
 * - Automatic conflict-free merging
 * - Offline-first with IndexedDB persistence
 * - User-aware undo/redo
 *
 * All CRDT details are hidden from the domain layer.
 */

import { IndexeddbPersistence, storeState } from 'y-indexeddb'
import * as Y from 'yjs'

import { GraphNode, GraphEdge } from '../../../../core/graphSchema'
import { GraphDomainEvent } from '../../domain/events/GraphDomainEvent'

import type { TGraphNode, TGraphEdge } from '../../../../core/graphSchema'
import type {
  IGraphStateRepository,
  IGraphStateRepositoryFactory,
  IUndoRedoManager,
  GraphSnapshot,
  GraphMetadata,
  SemanticLedgerSnapshot,
  RepositoryChange,
  ChangeListener,
  ChangeOrigin,
} from '../../domain/repositories/IGraphStateRepository'

// ============================================================================
// Constants
// ============================================================================

const CURRENT_SCHEMA_VERSION = 1
const MIN_SUPPORTED_VERSION = 1

// ============================================================================
// Yjs Undo/Redo Adapter
// ============================================================================

class YjsUndoRedoAdapter implements IUndoRedoManager {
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

  markBoundary(): void {
    this.undoManager.stopCapturing()
  }

  clear(): void {
    this.undoManager.clear()
  }
}

// ============================================================================
// Yjs Graph Repository Implementation
// ============================================================================

export class YjsGraphRepository implements IGraphStateRepository {
  private ydoc: Y.Doc
  private yNodes: Y.Map<TGraphNode>
  private yEdges: Y.Map<TGraphEdge>
  private yEvents: Y.Array<unknown>
  private yMeta: Y.Map<unknown>

  private undoManager: Y.UndoManager
  private undoRedoAdapter: YjsUndoRedoAdapter

  private persistence?: IndexeddbPersistence
  private listeners: Set<ChangeListener> = new Set()
  private documentId: string = ''
  private currentOrigin: ChangeOrigin = 'local'

  constructor(private readonly enablePersistence: boolean = true) {
    this.ydoc = new Y.Doc()
    this.yNodes = this.ydoc.getMap<TGraphNode>('nodes')
    this.yEdges = this.ydoc.getMap<TGraphEdge>('edges')
    this.yEvents = this.ydoc.getArray<unknown>('events')
    this.yMeta = this.ydoc.getMap<unknown>('meta')

    // Initialize undo manager tracking nodes, edges, and events (for visual history sync)
    this.undoManager = new Y.UndoManager([this.yNodes, this.yEdges, this.yEvents], {
      trackedOrigins: new Set(['local']),
      captureTimeout: 500, // 500ms batching window
    })
    this.undoRedoAdapter = new YjsUndoRedoAdapter(this.undoManager)

    // Set up change observation
    this.setupObservers()
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  async initialize(documentId: string): Promise<void> {
    this.documentId = documentId

    // Set up IndexedDB persistence
    if (this.enablePersistence) {
      this.persistence = new IndexeddbPersistence(documentId, this.ydoc)
      await this.persistence.whenSynced
    }

    // Initialize metadata if empty
    if (!this.yMeta.has('id')) {
      this.ydoc.transact(() => {
        this.yMeta.set('id', documentId)
        this.yMeta.set('title', 'Untitled')
        this.yMeta.set('theme', 'light')
        this.yMeta.set('version', CURRENT_SCHEMA_VERSION)
      }, 'init')
    }

    // Validate and migrate if needed
    this.validateAndMigrate()

    // Clear undo stack after initialization
    this.undoManager.clear()
  }

  async dispose(): Promise<void> {
    this.listeners.clear()
    this.undoManager.destroy()
    // Await IndexedDB close before callers deleteDatabase — otherwise delete
    // hits onblocked while y-indexeddb still holds the connection open.
    const persistence = this.persistence
    this.persistence = undefined
    if (persistence) {
      await persistence.destroy()
    }
    this.ydoc.destroy()
  }

  // ===========================================================================
  // Read Operations
  // ===========================================================================

  getSnapshot(): GraphSnapshot {
    const nodes = new Map<string, TGraphNode>()
    const edges = new Map<string, TGraphEdge>()

    this.yNodes.forEach((node, id) => {
      nodes.set(id, { ...node })
    })
    this.yEdges.forEach((edge, id) => {
      edges.set(id, { ...edge })
    })

    return {
      nodes,
      edges,
      events: this.yEvents.toArray() as GraphDomainEvent[],
    }
  }

  getMetadata(): GraphMetadata {
    return {
      id: (this.yMeta.get('id') as string) || this.documentId,
      title: (this.yMeta.get('title') as string) || 'Untitled',
      theme: (this.yMeta.get('theme') as string) || 'light',
      version: (this.yMeta.get('version') as number) || CURRENT_SCHEMA_VERSION,
      configuration: this.yMeta.get('configuration') as Record<string, unknown> | undefined,
      typeDependencies: this.yMeta.get('typeDependencies') as GraphMetadata['typeDependencies'],
      extensions: this.yMeta.get('extensions') as GraphMetadata['extensions'],
    }
  }

  getNode(id: string): TGraphNode | undefined {
    const node = this.yNodes.get(id)
    return node ? { ...node } : undefined
  }

  getEdge(id: string): TGraphEdge | undefined {
    const edge = this.yEdges.get(id)
    return edge ? { ...edge } : undefined
  }

  hasNode(id: string): boolean {
    return this.yNodes.has(id)
  }

  hasEdge(id: string): boolean {
    return this.yEdges.has(id)
  }

  // ===========================================================================
  // Write Operations
  // ===========================================================================

  saveNode(node: TGraphNode): void {
    // Validate structure before writing (defense in depth)
    this.validateNode(node)

    this.ydoc.transact(() => {
      this.yNodes.set(node.id, node)
    }, this.currentOrigin)
  }

  removeNode(id: string): void {
    this.ydoc.transact(() => {
      this.yNodes.delete(id)
    }, this.currentOrigin)
  }

  saveEdge(edge: TGraphEdge): void {
    // Validate structure before writing (defense in depth)
    this.validateEdge(edge)

    this.ydoc.transact(() => {
      this.yEdges.set(edge.id, edge)
    }, this.currentOrigin)
  }

  removeEdge(id: string): void {
    this.ydoc.transact(() => {
      this.yEdges.delete(id)
    }, this.currentOrigin)
  }

  clear(): void {
    this.ydoc.transact(() => {
      this.yNodes.clear()
      this.yEdges.clear()
      this.yEvents.delete(0, this.yEvents.length)
      // Reset metadata to defaults (preserve ID/Version)
      const id = this.yMeta.get('id')
      const version = this.yMeta.get('version')
      this.yMeta.clear()
      if (id) this.yMeta.set('id', id)
      if (version) this.yMeta.set('version', version)
    }, this.currentOrigin)
  }

  updateMetadata(patch: Partial<Omit<GraphMetadata, 'id' | 'version'>>): void {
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
    }, this.currentOrigin)

    // Metadata-only writes can race a rapid reload in tests and manual usage.
    // Trigger an explicit IndexedDB flush so the latest metadata is durable.
    if (this.persistence) {
      void storeState(this.persistence, true).catch((error: unknown) => {
        console.warn('Failed to flush metadata update to IndexedDB', error)
      })
    }
  }

  // ===========================================================================
  // Event Log Operations
  // ===========================================================================

  saveEvent(event: GraphDomainEvent): void {
    this.ydoc.transact(() => {
      this.yEvents.push([event])
    }, this.currentOrigin)
  }

  saveEvents(events: GraphDomainEvent[]): void {
    this.ydoc.transact(() => {
      this.yEvents.push(events)
    }, this.currentOrigin)
  }

  // ===========================================================================
  // Batch Operations
  // ===========================================================================

  batch(operations: () => void): void {
    this.ydoc.transact(() => {
      operations()
    }, this.currentOrigin)
  }

  // ===========================================================================
  // Undo/Redo
  // ===========================================================================

  getUndoRedoManager(): IUndoRedoManager {
    return this.undoRedoAdapter
  }

  // ===========================================================================
  // Change Observation
  // ===========================================================================

  onChange(listener: ChangeListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private setupObservers(): void {
    // Track affected IDs across a transaction
    let affectedNodeIds: string[] = []
    let affectedEdgeIds: string[] = []
    let eventsChanged = false
    let pendingNotify = false

    const scheduleNotify = (origin: ChangeOrigin) => {
      if (pendingNotify) return
      pendingNotify = true

      // Batch notifications within same tick
      queueMicrotask(() => {
        pendingNotify = false

        if (affectedNodeIds.length > 0 || affectedEdgeIds.length > 0) {
          const change: RepositoryChange = {
            origin,
            affectedNodeIds: [...affectedNodeIds],
            affectedEdgeIds: [...affectedEdgeIds],
            eventsChanged,
          }

          affectedNodeIds = []
          affectedEdgeIds = []
          eventsChanged = false

          this.notifyListeners(change)
        }
      })
    }

    this.yNodes.observe((event) => {
      // Validate incoming synced data
      this.validateSyncedNodes(event)

      event.changes.keys.forEach((_, key) => {
        affectedNodeIds.push(key)
      })
      scheduleNotify(this.getOriginFromTransaction(event.transaction))
    })

    this.yEdges.observe((event) => {
      // Validate incoming synced data
      this.validateSyncedEdges(event)

      event.changes.keys.forEach((_, key) => {
        affectedEdgeIds.push(key)
      })
      scheduleNotify(this.getOriginFromTransaction(event.transaction))
    })
  }

  private getOriginFromTransaction(transaction: Y.Transaction): ChangeOrigin {
    const origin: unknown = transaction.origin
    if (origin === 'local') return 'local'
    if (origin === 'undo') return 'undo'
    if (origin === 'redo') return 'redo'
    if (origin === null || origin === undefined) return 'remote'
    return 'local'
  }

  private notifyListeners(change: RepositoryChange): void {
    for (const listener of this.listeners) {
      try {
        listener(change)
      } catch (error) {
        console.error('Repository change listener error:', error)
      }
    }
  }

  // ===========================================================================
  // Validation
  // ===========================================================================

  private validateNode(node: TGraphNode): void {
    const result = GraphNode.safeParse(node)
    if (!result.success) {
      throw new Error(`Invalid node structure: ${result.error.message}`)
    }
  }

  private validateEdge(edge: TGraphEdge): void {
    const result = GraphEdge.safeParse(edge)
    if (!result.success) {
      throw new Error(`Invalid edge structure: ${result.error.message}`)
    }
  }

  private validateSyncedNodes(event: Y.YMapEvent<TGraphNode>): void {
    event.changes.keys.forEach((change, key) => {
      if (change.action === 'add' || change.action === 'update') {
        const node = this.yNodes.get(key)
        if (node) {
          const result = GraphNode.safeParse(node)
          if (!result.success) {
            console.error(`Rejecting corrupted node from sync: ${key}`, result.error)
            // Remove corrupted data
            this.ydoc.transact(() => {
              this.yNodes.delete(key)
            }, 'validation')
          }
        }
      }
    })
  }

  private validateSyncedEdges(event: Y.YMapEvent<TGraphEdge>): void {
    event.changes.keys.forEach((change, key) => {
      if (change.action === 'add' || change.action === 'update') {
        const edge = this.yEdges.get(key)
        if (edge) {
          const result = GraphEdge.safeParse(edge)
          if (!result.success) {
            console.error(`Rejecting corrupted edge from sync: ${key}`, result.error)
            // Remove corrupted data
            this.ydoc.transact(() => {
              this.yEdges.delete(key)
            }, 'validation')
          }
        }
      }
    })
  }

  // ===========================================================================
  // Versioning & Migration
  // ===========================================================================

  private validateAndMigrate(): void {
    const version = (this.yMeta.get('version') as number) || 1

    if (version > CURRENT_SCHEMA_VERSION) {
      throw new Error(
        `Document version ${version} is newer than supported version ${CURRENT_SCHEMA_VERSION}. ` +
          'Please upgrade the application.'
      )
    }

    if (version < MIN_SUPPORTED_VERSION) {
      throw new Error(
        `Document version ${version} is too old. Minimum supported version is ${MIN_SUPPORTED_VERSION}.`
      )
    }

    // Run migrations in sequence
    if (version < CURRENT_SCHEMA_VERSION) {
      this.ydoc.transact(() => {
        // Migration v1 -> v2 would go here when needed
        // this.migrateV1toV2()

        // Update version after all migrations
        this.yMeta.set('version', CURRENT_SCHEMA_VERSION)
      }, 'migration')

      // Clear undo stack after migration
      this.undoManager.clear()
    }
  }

  // Example migration (for future use)
  // private migrateV1toV2(): void {
  //   this.yNodes.forEach((node, id) => {
  //     if (node.description === undefined) {
  //       this.yNodes.set(id, { ...node, description: '' })
  //     }
  //   })
  // }

  // ===========================================================================
  // Export/Import
  // ===========================================================================

  exportJSON(): {
    metadata: GraphMetadata
    snapshot: { nodes: TGraphNode[]; edges: TGraphEdge[] }
  } {
    const snapshot = this.getSnapshot()
    return {
      metadata: this.getMetadata(),
      snapshot: {
        nodes: Array.from(snapshot.nodes.values()),
        edges: Array.from(snapshot.edges.values()),
      },
    }
  }

  exportBinary(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc)
  }

  importBinary(data: Uint8Array): void {
    Y.applyUpdate(this.ydoc, data)
    this.validateAndMigrate()
  }

  exportSemanticLedgerJSON(): SemanticLedgerSnapshot {
    return {
      metadata: this.getMetadata(),
      events: this.yEvents.toArray() as GraphDomainEvent[],
    }
  }

  importSemanticLedgerJSON(data: SemanticLedgerSnapshot): void {
    this.ydoc.transact(() => {
      this.yEvents.delete(0, this.yEvents.length)
      if (data.events.length > 0) {
        this.yEvents.push(data.events)
      }

      this.yMeta.set('id', data.metadata.id)
      this.yMeta.set('title', data.metadata.title)
      this.yMeta.set('theme', data.metadata.theme)
      this.yMeta.set('version', data.metadata.version)
      if (data.metadata.configuration !== undefined) {
        this.yMeta.set('configuration', data.metadata.configuration)
      } else {
        this.yMeta.delete('configuration')
      }
      if (data.metadata.typeDependencies !== undefined) {
        this.yMeta.set('typeDependencies', data.metadata.typeDependencies)
      } else {
        this.yMeta.delete('typeDependencies')
      }
      if (data.metadata.extensions !== undefined) {
        this.yMeta.set('extensions', data.metadata.extensions)
      } else {
        this.yMeta.delete('extensions')
      }
    }, this.currentOrigin)

    this.validateAndMigrate()
  }

  // ===========================================================================
  // Advanced: Access to Yjs doc for sync providers (internal use only)
  // ===========================================================================

  /** @internal For use by sync providers (WebSocket, WebRTC) */
  get _ydoc(): Y.Doc {
    return this.ydoc
  }
}

// ============================================================================
// Factory Implementation
// ============================================================================

export class YjsGraphRepositoryFactory implements IGraphStateRepositoryFactory {
  constructor(private readonly enablePersistence: boolean = true) {}

  async create(documentId: string): Promise<IGraphStateRepository> {
    const repository = new YjsGraphRepository(this.enablePersistence)
    await repository.initialize(documentId)
    return repository
  }
}
