import { Edge } from './Edge'
import { Node } from './Node'
import { NodeData } from './NodeData'
import { Position } from './Position'
import { GraphNode, GraphEdge } from '../../../../core/graphSchema'
import { EventFactory } from '../events/EventFactory'
import { EventHandlerRegistry } from '../events/EventHandlerRegistry'
import { GraphDomainEvent } from '../events/GraphDomainEvent'
import { DomainError, DomainErrors } from '../shared/DomainError'
import { GraphId, NodeId, UserId, EdgeId } from '../shared/EntityId'
import { Result } from '../shared/Result'

import type { TTheme, TGraphDoc, TGraphNode, TGraphEdge } from '../../../../core/graphSchema'
import type { IGraphStateRepository, RepositoryChange } from '../repositories/IGraphStateRepository'

export interface GraphConfiguration {
  nodeTypes?: NonNullable<NonNullable<TGraphDoc['configuration']>['nodeTypes']>
  quickActionTypes?: NonNullable<NonNullable<TGraphDoc['configuration']>['quickActionTypes']>
  appearance?: NonNullable<NonNullable<TGraphDoc['configuration']>['appearance']>
  layout?: NonNullable<NonNullable<TGraphDoc['configuration']>['layout']>
  constraints?: GraphConstraints
}

/**
 * Constraints on graph structure and behavior
 */
export interface GraphConstraints {
  /** If true, prevents creation of edges that would form cycles (enforces DAG) */
  allowCycles?: boolean
  /** Maximum depth of nested subgraphs (parent-child hierarchy) */
  maxNestingDepth?: number
}

export const DEFAULT_CONSTRAINTS: GraphConstraints = {
  allowCycles: true,
  maxNestingDepth: 5,
}

/**
 * Domain event listener for plugins and notifications
 */
export type DomainEventListener = (event: GraphDomainEvent) => void

/**
 * Repository change listener
 */
export type RepositoryChangeListener = (change: RepositoryChange) => void

export class GraphDocument {
  // Internal registry for legacy event-sourced mode
  private registry: EventHandlerRegistry

  // Initial state snapshot for legacy undo (repository mode uses repository's undo)
  private _initialNodes: Map<string, Node>
  private _initialEdges: Map<string, Edge>

  // Repository backend (optional - if not provided, uses legacy event-sourced mode)
  private _repository?: IGraphStateRepository
  private _repositoryUnsubscribe?: () => void

  // Domain event listeners (for plugins, audit, notifications)
  private _eventListeners: Set<DomainEventListener> = new Set()
  private _changeListeners: Set<RepositoryChangeListener> = new Set()

  private constructor(
    public readonly id: GraphId,
    public title: string,
    public _nodes: Map<string, Node>,
    public _edges: Map<string, Edge>,
    private _events: GraphDomainEvent[],
    private _cursor: number,
    public readonly userId?: UserId,
    public theme: TTheme = 'light',
    public configuration?: GraphConfiguration,
    public typeDependencies?: TGraphDoc['typeDependencies'],
    public extensions?: TGraphDoc['extensions']
  ) {
    this.registry = new EventHandlerRegistry()

    // Deep clone initial state for legacy mode
    this._initialNodes = new Map()
    _nodes.forEach((n, id) => this._initialNodes.set(id, n.clone()))

    this._initialEdges = new Map()
    _edges.forEach((e, id) => this._initialEdges.set(id, e.clone()))
  }

  static create(props: {
    title: string
    userId?: string
    id?: string
    configuration?: GraphConfiguration
    typeDependencies?: TGraphDoc['typeDependencies']
    extensions?: TGraphDoc['extensions']
  }): Result<GraphDocument, DomainError> {
    if (props.title.trim().length === 0) {
      return Result.fail(DomainErrors.emptyField('title'))
    }

    const graphId = props.id ? GraphId.fromString(props.id).getValue() : GraphId.create()
    const userId = props.userId ? UserId.fromString(props.userId).getValue() : undefined

    return Result.ok(
      new GraphDocument(
        graphId,
        props.title,
        new Map(),
        new Map(),
        [],
        0,
        userId,
        'light',
        props.configuration,
        props.typeDependencies,
        props.extensions
      )
    )
  }

  static restore(props: {
    id: string
    title: string
    nodes: Node[]
    edges: Edge[]
    events: GraphDomainEvent[]
    cursor: number
    userId?: string
    theme?: string
    configuration?: GraphConfiguration
    typeDependencies?: TGraphDoc['typeDependencies']
    extensions?: TGraphDoc['extensions']
  }): Result<GraphDocument, DomainError> {
    const nodeMap = new Map<string, Node>()
    props.nodes.forEach((n) => nodeMap.set(n.id.toString(), n))

    const edgeMap = new Map<string, Edge>()
    props.edges.forEach((e) => edgeMap.set(e.id.toString(), e))

    const graphIdRes = GraphId.fromString(props.id)
    if (graphIdRes.isFailure()) return Result.fail(graphIdRes.getError())

    const userId = props.userId ? UserId.fromString(props.userId).getValue() : undefined

    return Result.ok(
      new GraphDocument(
        graphIdRes.getValue(),
        props.title,
        nodeMap,
        edgeMap,
        props.events,
        props.cursor,
        userId,
        props.theme as TTheme,
        props.configuration,
        props.typeDependencies,
        props.extensions
      )
    )
  }

  // ===========================================================================
  // Repository Integration
  // ===========================================================================

  /**
   * Attach a state repository backend.
   * When attached, state is persisted via the repository.
   *
   * @param repository - The repository to attach
   * @param options - Attachment options
   * @param options.skipInitialSync - If true, don't sync from repo on attach (for migration)
   */
  attachRepository(
    repository: IGraphStateRepository,
    options?: { skipInitialSync?: boolean }
  ): void {
    this.detachRepository()

    this._repository = repository

    // Subscribe to repository changes
    this._repositoryUnsubscribe = repository.onChange((change) => {
      this.syncFromRepository()
      this.notifyChangeListeners(change)
    })

    // Initial sync from repository (unless skipped for migration)
    if (!options?.skipInitialSync) {
      this.syncFromRepository()
    }
  }

  /**
   * Detach the repository backend
   */
  detachRepository(): void {
    if (this._repositoryUnsubscribe) {
      this._repositoryUnsubscribe()
      this._repositoryUnsubscribe = undefined
    }
    this._repository = undefined
  }

  /**
   * Check if repository is attached
   */
  get hasRepository(): boolean {
    return this._repository !== undefined
  }

  /**
   * Get the state repository (for advanced use cases)
   */
  get repository(): IGraphStateRepository | undefined {
    return this._repository
  }

  /**
   * Push local state to repository (for migration)
   */
  pushToRepository(): void {
    if (!this._repository) return

    this._repository.batch(() => {
      // Push nodes
      for (const node of this._nodes.values()) {
        const dto = this.nodeToDTO(node)
        this._repository!.saveNode(dto)
      }
      // Push edges
      for (const edge of this._edges.values()) {
        const dto = this.edgeToDTO(edge)
        this._repository!.saveEdge(dto)
      }
      // Push metadata
      this._repository!.updateMetadata({
        title: this.title,
        theme: this.theme,
        configuration: this.configuration as Record<string, unknown>,
        typeDependencies: this.typeDependencies,
        extensions: this.extensions,
      })
    })

    // Clear repository's undo stack after migration
    this._repository.getUndoRedoManager().clear()
  }

  private syncFromRepository(): void {
    if (!this._repository) return

    const snapshot = this._repository.getSnapshot()
    const metadata = this._repository.getMetadata()

    // Rebuild local nodes
    this._nodes.clear()
    for (const [id, dto] of snapshot.nodes) {
      const nodeResult = Node.restore({
        id: dto.id,
        type: dto.type,
        label: dto.label,
        position: dto.position,
        data: dto.data,
        parentId: dto.parentId,
      })
      if (nodeResult.isSuccess()) {
        this._nodes.set(id, nodeResult.getValue())
      }
    }

    // Rebuild local edges
    this._edges.clear()
    for (const [id, dto] of snapshot.edges) {
      const edgeIdResult = EdgeId.fromString(dto.id)
      if (edgeIdResult.isSuccess()) {
        const edge = new Edge(
          edgeIdResult.getValue(),
          dto.source,
          dto.target,
          dto.label,
          dto.style,
          dto.data as import('./Edge').EdgeData | undefined
        )
        this._edges.set(id, edge)
      }
    }

    // Sync metadata
    this.title = metadata.title
    this.theme = metadata.theme as TTheme
    if (metadata.configuration) {
      this.configuration = metadata.configuration
    }
    this.typeDependencies = metadata.typeDependencies
    this.extensions = metadata.extensions

    // Invalidate caches
    this.invalidateCycleCache()
  }

  // ===========================================================================
  // Event Listeners (for plugins, audit, notifications)
  // ===========================================================================

  /**
   * Subscribe to domain events
   */
  onDomainEvent(listener: DomainEventListener): () => void {
    this._eventListeners.add(listener)
    return () => this._eventListeners.delete(listener)
  }

  /**
   * Subscribe to repository changes
   */
  onRepositoryChange(listener: RepositoryChangeListener): () => void {
    this._changeListeners.add(listener)
    return () => this._changeListeners.delete(listener)
  }

  private emitDomainEvent(event: GraphDomainEvent): void {
    for (const listener of this._eventListeners) {
      try {
        listener(event)
      } catch (error) {
        console.error('Domain event listener error:', error)
      }
    }
  }

  private notifyChangeListeners(change: RepositoryChange): void {
    for (const listener of this._changeListeners) {
      try {
        listener(change)
      } catch (error) {
        console.error('Repository change listener error:', error)
      }
    }
  }

  // ===========================================================================
  // DTO Conversion with Zod Validation
  // ===========================================================================

  private nodeToDTO(node: Node): TGraphNode {
    const dto: TGraphNode = {
      id: node.id.toString(),
      type: node.type,
      label: node.label,
      position: node.position.toDTO(),
      data: node.data.toDTO(),
      parentId: node.parentId,
    }

    // Validate structure (throws if invalid)
    const result = GraphNode.safeParse(dto)
    if (!result.success) {
      throw new Error(`Invalid node structure: ${result.error.message}`)
    }

    return result.data
  }

  private edgeToDTO(edge: Edge): TGraphEdge {
    const dto: TGraphEdge = {
      id: edge.id.toString(),
      source: edge.source,
      target: edge.target,
      label: edge.label,
      style: edge.style,
      data: edge.data,
    }

    // Validate structure (throws if invalid)
    const result = GraphEdge.safeParse(dto)
    if (!result.success) {
      throw new Error(`Invalid edge structure: ${result.error.message}`)
    }

    return result.data
  }

  // ===========================================================================
  // Node Operations
  // ===========================================================================

  addNode(node: Node): Result<void, DomainError> {
    const nodeId = node.id.toString()

    // Check for duplicates
    if (this.hasRepository) {
      if (this._repository!.hasNode(nodeId)) {
        return Result.fail(DomainErrors.nodeAlreadyExists(nodeId))
      }
    } else {
      if (this._nodes.has(nodeId)) {
        return Result.fail(DomainErrors.nodeAlreadyExists(nodeId))
      }
    }

    // Validate and persist
    try {
      const dto = this.nodeToDTO(node)

      if (this.hasRepository) {
        this._repository!.saveNode(dto)
        // Record event for log visibility
        this.recordEvent(EventFactory.nodeCreated(node))
      } else {
        // Legacy mode
        const event = EventFactory.nodeCreated(node)
        const result = this.registry.dispatch(this, event)
        if (result.isFailure()) return result
        this.recordEvent(event)
      }

      // Emit domain event for plugins
      this.emitDomainEvent(EventFactory.nodeCreated(node))

      return Result.ok()
    } catch (error) {
      return Result.fail(DomainErrors.internalError((error as Error).message))
    }
  }

  removeNode(id: NodeId): Result<void, DomainError> {
    return this.removeNodes([id.toString()])
  }

  updateNode(
    id: string,
    patch: { label?: string; data?: Record<string, unknown> }
  ): Result<void, DomainError> {
    // In repository mode, check repository directly (local cache may be out of sync)
    if (this.hasRepository) {
      const existingDTO = this._repository!.getNode(id)
      if (!existingDTO) return Result.fail(DomainErrors.nodeNotFound(id))

      const updatedDTO: TGraphNode = {
        ...existingDTO,
        label: patch.label ?? existingDTO.label,
        data: patch.data ? { ...existingDTO.data, ...patch.data } : existingDTO.data,
      }

      // Validate structure
      const result = GraphNode.safeParse(updatedDTO)
      if (!result.success) {
        return Result.fail(DomainErrors.internalError(result.error.message))
      }

      this._repository!.saveNode(result.data)

      // Emit domain events
      if (patch.label !== undefined) {
        const event = EventFactory.nodeLabelUpdated(id, patch.label)
        this.emitDomainEvent(event)
        this.recordEvent(event)
      }
      if (patch.data) {
        const event = EventFactory.nodeDataUpdated(id, patch.data)
        this.emitDomainEvent(event)
        this.recordEvent(event)
      }

      return Result.ok()
    }

    // Legacy mode - check local cache
    const node = this._nodes.get(id)
    if (!node) return Result.fail(DomainErrors.nodeNotFound(id))

    const events: GraphDomainEvent[] = []

    if (patch.label !== undefined && patch.label !== node.label) {
      events.push(EventFactory.nodeLabelUpdated(id, patch.label))
    }

    if (patch.data) {
      const currentData = node.data.toDTO()
      const mergedData = { ...currentData, ...patch.data }
      events.push(EventFactory.nodeDataUpdated(id, mergedData))
    }

    if (events.length === 0) return Result.ok()

    if (events.length === 1) {
      const event = events[0]
      const result = this.registry.dispatch(this, event)
      if (result.isFailure()) return result
      this.recordEvent(event)
      this.emitDomainEvent(event)
      return Result.ok()
    }

    return this.commitTransaction(events)
  }

  removeNodes(ids: string[]): Result<void, DomainError> {
    if (this.hasRepository) {
      const snapshot = this._repository!.getSnapshot()

      this._repository!.batch(() => {
        // Remove edges connected to these nodes first
        for (const [edgeId, edge] of snapshot.edges) {
          if (ids.includes(edge.source) || ids.includes(edge.target)) {
            this._repository!.removeEdge(edgeId)
            this.emitDomainEvent(EventFactory.edgeRemoved(edgeId))
          }
        }
        // Remove nodes
        for (const id of ids) {
          if (snapshot.nodes.has(id)) {
            this._repository!.removeNode(id)
            const event = EventFactory.nodeRemoved(id)
            this.emitDomainEvent(event)
            // Record event for log visibility (need to call this in context of GraphDocument)
          }
        }
      })

      // Batch record events after repository transaction
      // We can't record inside the batch callback easily if we want to use 'this' methods that might rely on state,
      // but here we just need to push to the log.
      const edgesToRemove = new Set<string>()
      // Re-calculate impacted edges for logging purposes using current state (snapshot might be safer but local state is close enough for log)
      ids.forEach((id) => {
        this._edges.forEach((e) => {
          if (e.source === id || e.target === id) edgesToRemove.add(e.id.toString())
        })
      })

      edgesToRemove.forEach((eid) => this.recordEvent(EventFactory.edgeRemoved(eid)))
      ids.forEach((id) => this.recordEvent(EventFactory.nodeRemoved(id)))

      return Result.ok()
    }

    // Legacy mode
    const events: GraphDomainEvent[] = []
    const edgesToRemove = new Set<string>()

    ids.forEach((nodeId) => {
      if (!this._nodes.has(nodeId)) return
      this._edges.forEach((e) => {
        if (e.source === nodeId || e.target === nodeId) {
          edgesToRemove.add(e.id.toString())
        }
      })
    })

    edgesToRemove.forEach((eid) => {
      events.push(EventFactory.edgeRemoved(eid))
    })

    ids.forEach((nodeId) => {
      if (this._nodes.has(nodeId)) {
        events.push(EventFactory.nodeRemoved(nodeId))
      }
    })

    return this.commitTransaction(events)
  }

  moveNode(id: NodeId, position: { x: number; y: number }): Result<void, DomainError> {
    const nodeIdStr = id.toString()

    if (this.hasRepository) {
      const existingDTO = this._repository!.getNode(nodeIdStr)
      if (!existingDTO) return Result.fail(DomainErrors.nodeNotFound(nodeIdStr))

      const updatedDTO: TGraphNode = {
        ...existingDTO,
        position: { x: position.x, y: position.y },
      }

      this._repository!.saveNode(updatedDTO)

      const posResult = Position.create(position.x, position.y)
      if (posResult.isSuccess()) {
        const event = EventFactory.nodeMoved(nodeIdStr, posResult.getValue())
        this.emitDomainEvent(event)
        this.recordEvent(event)
      }

      return Result.ok()
    }

    // Legacy mode
    const node = this._nodes.get(nodeIdStr)
    if (!node) return Result.fail(DomainErrors.nodeNotFound(nodeIdStr))

    const posResult = Position.create(position.x, position.y)
    if (posResult.isFailure()) {
      return Result.fail(posResult.getError())
    }

    const event = EventFactory.nodeMoved(nodeIdStr, posResult.getValue())
    const result = this.registry.dispatch(this, event)
    if (result.isFailure()) return result

    this.recordEvent(event)
    this.emitDomainEvent(event)
    return Result.ok()
  }

  // ===========================================================================
  // Edge Operations
  // ===========================================================================

  addEdge(edge: Edge): Result<void, DomainError> {
    const edgeId = edge.id.toString()

    // Validate source/target exist
    if (this.hasRepository) {
      if (this._repository!.hasEdge(edgeId)) {
        return Result.fail(DomainErrors.edgeAlreadyExists(edgeId))
      }
      if (!this._repository!.hasNode(edge.source)) {
        return Result.fail(DomainErrors.nodeNotFound(edge.source))
      }
      if (!this._repository!.hasNode(edge.target)) {
        return Result.fail(DomainErrors.nodeNotFound(edge.target))
      }
    } else {
      if (this._edges.has(edgeId)) {
        return Result.fail(DomainErrors.edgeAlreadyExists(edgeId))
      }
      if (!this._nodes.has(edge.source)) {
        return Result.fail(DomainErrors.nodeNotFound(edge.source))
      }
      if (!this._nodes.has(edge.target)) {
        return Result.fail(DomainErrors.nodeNotFound(edge.target))
      }
    }

    // Validate and persist
    try {
      const dto = this.edgeToDTO(edge)

      if (this.hasRepository) {
        this._repository!.saveEdge(dto)
      } else {
        // Legacy mode
        const event = EventFactory.edgeCreated(edge)
        const result = this.registry.dispatch(this, event)
        if (result.isFailure()) return result
        this.recordEvent(event)
      }

      // Emit domain event
      // Emit domain event
      const event = EventFactory.edgeCreated(edge)
      this.emitDomainEvent(event)
      this.recordEvent(event)

      return Result.ok()
    } catch (error) {
      return Result.fail(DomainErrors.internalError((error as Error).message))
    }
  }

  removeEdge(id: { toString(): string }): Result<void, DomainError> {
    const edgeId = id.toString()

    if (this.hasRepository) {
      if (!this._repository!.hasEdge(edgeId)) {
        return Result.fail(DomainErrors.edgeNotFound(edgeId))
      }

      this._repository!.removeEdge(edgeId)
      const event = EventFactory.edgeRemoved(edgeId)
      this.emitDomainEvent(event)
      this.recordEvent(event)

      return Result.ok()
    }

    // Legacy mode
    if (!this._edges.has(edgeId)) {
      return Result.fail(DomainErrors.edgeNotFound(edgeId))
    }

    const event = EventFactory.edgeRemoved(edgeId)
    const result = this.registry.dispatch(this, event)
    if (result.isFailure()) return result

    this.recordEvent(event)
    this.emitDomainEvent(event)
    return Result.ok()
  }

  updateEdge(
    id: string,
    patch: { label?: string; style?: import('./Edge').EdgeStyle }
  ): Result<void, DomainError> {
    if (this.hasRepository) {
      const existingDTO = this._repository!.getEdge(id)
      if (!existingDTO) return Result.fail(DomainErrors.edgeNotFound(id))

      const updatedDTO: TGraphEdge = {
        ...existingDTO,
        label: patch.label ?? existingDTO.label,
        style: patch.style ? { ...existingDTO.style, ...patch.style } : existingDTO.style,
      }

      const result = GraphEdge.safeParse(updatedDTO)
      if (!result.success) {
        return Result.fail(DomainErrors.internalError(result.error.message))
      }

      this._repository!.saveEdge(result.data)

      if (patch.label !== undefined) {
        const event = EventFactory.edgeLabelUpdated(id, patch.label)
        this.emitDomainEvent(event)
        this.recordEvent(event)
      }
      if (patch.style !== undefined) {
        const event = EventFactory.edgeStyleUpdated(id, patch.style)
        this.emitDomainEvent(event)
        this.recordEvent(event)
      }

      return Result.ok()
    }

    // Legacy mode
    const edge = this._edges.get(id)
    if (!edge) return Result.fail(DomainErrors.edgeNotFound(id))

    const events: GraphDomainEvent[] = []

    if (patch.label !== undefined && patch.label !== edge.label) {
      events.push(EventFactory.edgeLabelUpdated(id, patch.label))
    }

    if (patch.style !== undefined) {
      events.push(EventFactory.edgeStyleUpdated(id, patch.style))
    }

    if (events.length === 0) return Result.ok()

    if (events.length === 1) {
      const event = events[0]
      const result = this.registry.dispatch(this, event)
      if (result.isFailure()) return result
      this.recordEvent(event)
      this.emitDomainEvent(event)
      return Result.ok()
    }

    return this.commitTransaction(events)
  }

  // ===========================================================================
  // Layout
  // ===========================================================================

  applyLayout(positions: { nodeId: string; x: number; y: number }[]): Result<void, DomainError> {
    if (this.hasRepository) {
      this._repository!.batch(() => {
        for (const pos of positions) {
          const existingDTO = this._repository!.getNode(pos.nodeId)
          if (existingDTO) {
            this._repository!.saveNode({
              ...existingDTO,
              position: { x: pos.x, y: pos.y },
            })
          }
        }
      })
      return Result.ok()
    }

    // Legacy mode
    const events: GraphDomainEvent[] = []

    for (const pos of positions) {
      const node = this._nodes.get(pos.nodeId)
      if (!node) continue
      if (node.position.x === pos.x && node.position.y === pos.y) continue

      const positionResult = Position.create(pos.x, pos.y)
      if (positionResult.isFailure()) {
        return Result.fail(positionResult.getError())
      }

      events.push(EventFactory.nodeMoved(pos.nodeId, positionResult.getValue()))
    }

    return this.commitTransaction(events)
  }

  // ===========================================================================
  // Configuration
  // ===========================================================================

  updateConfiguration(config: Partial<GraphConfiguration>): Result<void, DomainError> {
    this.configuration = {
      ...this.configuration,
      ...config,
    }

    if (this.hasRepository) {
      this._repository!.updateMetadata({
        configuration: this.configuration as Record<string, unknown>,
      })
    }

    return Result.ok()
  }

  updateTypeDependencies(
    dependencies: NonNullable<TGraphDoc['typeDependencies']>
  ): Result<void, DomainError> {
    this.typeDependencies = dependencies

    if (this.hasRepository) {
      this._repository!.updateMetadata({ typeDependencies: dependencies })
    }

    return Result.ok()
  }

  updateExtensions(extensions: NonNullable<TGraphDoc['extensions']>): Result<void, DomainError> {
    this.extensions = extensions

    if (this.hasRepository) {
      this._repository!.updateMetadata({ extensions })
    }

    return Result.ok()
  }

  // ===========================================================================
  // Undo/Redo
  // ===========================================================================

  canUndo(): boolean {
    if (this.hasRepository) {
      return this._repository!.getUndoRedoManager().canUndo()
    }
    return this._cursor > 0
  }

  canRedo(): boolean {
    if (this.hasRepository) {
      return this._repository!.getUndoRedoManager().canRedo()
    }
    return this._cursor < this._events.length
  }

  undo(): Result<void, DomainError> {
    if (this.hasRepository) {
      this._repository!.getUndoRedoManager().undo()
      return Result.ok()
    }

    if (!this.canUndo()) return Result.ok()
    this._cursor--
    return this.rebuildState()
  }

  redo(): Result<void, DomainError> {
    if (this.hasRepository) {
      this._repository!.getUndoRedoManager().redo()
      return Result.ok()
    }

    if (!this.canRedo()) return Result.ok()
    const event = this._events[this._cursor]
    this._cursor++
    return this.registry.dispatch(this, event)
  }

  jumpTo(index: number): Result<void, DomainError> {
    if (this.hasRepository) {
      return Result.fail(DomainErrors.unsupportedOperation('jumpTo with repository'))
    }

    if (index < 0 || index > this._events.length) {
      return Result.fail(DomainErrors.outOfRange('index', 0, this._events.length, index))
    }
    this._cursor = index
    return this.rebuildState()
  }

  // ===========================================================================
  // Legacy Event Handling
  // ===========================================================================

  commitTransaction(events: GraphDomainEvent[]): Result<void, DomainError> {
    if (events.length === 0) return Result.ok()

    const batchEvent = EventFactory.transaction(events)
    const result = this.registry.dispatch(this, batchEvent)
    if (result.isFailure()) return result

    this.recordEvent(batchEvent)

    // Emit all events for plugins
    for (const event of events) {
      this.emitDomainEvent(event)
    }

    return Result.ok()
  }

  private rebuildState(): Result<void, DomainError> {
    this._nodes.clear()
    this._edges.clear()

    this._initialNodes.forEach((n, id) => this._nodes.set(id, n.clone()))
    this._initialEdges.forEach((e, id) => this._edges.set(id, e.clone()))

    for (let i = 0; i < this._cursor; i++) {
      const event = this._events[i]
      const result = this.registry.dispatch(this, event)
      if (result.isFailure()) return result
    }

    return Result.ok()
  }

  public recordEvent(event: GraphDomainEvent): void {
    if (this._cursor < this._events.length) {
      this._events = this._events.slice(0, this._cursor)
    }
    this._events.push(event)
    this._cursor++
  }

  public replaceEvents(events: GraphDomainEvent[]): void {
    this._events = events
  }

  // ===========================================================================
  // Internal State Mutators (for EventHandlerRegistry in legacy mode)
  // ===========================================================================

  /** @internal */
  _applyNodeCreated(node: Node): void {
    this._nodes.set(node.id.toString(), node)
  }

  /** @internal */
  _applyNodeRemoved(nodeId: string): void {
    this._nodes.delete(nodeId)
  }

  /** @internal */
  _applyNodeMoved(nodeId: string, position: Position): void {
    this._nodes.get(nodeId)?.moveTo(position)
  }

  /** @internal */
  _applyNodeLabelUpdated(nodeId: string, label: string): void {
    this._nodes.get(nodeId)?.updateLabel(label)
  }

  /** @internal */
  _applyNodeDataUpdated(nodeId: string, data: NodeData): void {
    this._nodes.get(nodeId)?.updateData(data)
  }

  /** @internal */
  _applyNodeParentUpdated(nodeId: string, parentId: string | undefined): void {
    const node = this._nodes.get(nodeId)
    if (node) {
      node.updateParentId(parentId)
    }
  }

  /** @internal */
  _applyEdgeCreated(edge: Edge): void {
    this._edges.set(edge.id.toString(), edge)
    this.invalidateCycleCache()
  }

  /** @internal */
  _applyEdgeRemoved(edgeId: string): void {
    this._edges.delete(edgeId)
    if (this._isAcyclicCache !== true) {
      this.invalidateCycleCache()
    }
  }

  /** @internal */
  _applyEdgeLabelUpdated(edgeId: string, label: string): void {
    this._edges.get(edgeId)?.updateLabel(label)
  }

  /** @internal */
  _applyEdgeStyleUpdated(edgeId: string, style: import('./Edge').EdgeStyle): void {
    this._edges.get(edgeId)?.updateStyle(style)
    this.invalidateCycleCache()
  }

  // ===========================================================================
  // Accessors
  // ===========================================================================

  get cursor(): number {
    return this._cursor
  }

  get nodes(): Node[] {
    return Array.from(this._nodes.values())
  }

  get edges(): Edge[] {
    return Array.from(this._edges.values())
  }

  get events(): GraphDomainEvent[] {
    return this._events
  }

  get constraints(): GraphConstraints {
    return this.configuration?.constraints || DEFAULT_CONSTRAINTS
  }

  // ===========================================================================
  // Cycle Detection (cached)
  // ===========================================================================

  private _isAcyclicCache: boolean | null = null
  private _cyclesCache: string[][] | null = null
  private _graphStructureVersion: number = 0

  get isAcyclic(): boolean {
    const currentVersion = this._events.length
    if (this._isAcyclicCache !== null && this._graphStructureVersion === currentVersion) {
      return this._isAcyclicCache
    }

    const hasCycle = this.hasAnyCycle()
    this._isAcyclicCache = !hasCycle
    this._graphStructureVersion = currentVersion
    return this._isAcyclicCache
  }

  get cycles(): string[][] {
    const currentVersion = this._events.length
    if (this._cyclesCache !== null && this._graphStructureVersion === currentVersion) {
      return this._cyclesCache
    }

    const cycles = this.detectCycles(20)
    this._cyclesCache = cycles
    this._graphStructureVersion = currentVersion
    return this._cyclesCache
  }

  get stronglyConnectedComponents(): string[][] {
    return this.findStronglyConnectedComponents()
  }

  public wouldCreateCycle(sourceId: string, targetId: string): boolean {
    if (sourceId === targetId) return true
    return this.canReach(targetId, sourceId)
  }

  public invalidateCycleCache(): void {
    this._isAcyclicCache = null
    this._cyclesCache = null
  }

  private hasAnyCycle(): boolean {
    const visited = new Set<string>()
    const recursionStack = new Set<string>()

    const adjacency = this.buildAdjacencyList()

    const dfs = (nodeId: string): boolean => {
      visited.add(nodeId)
      recursionStack.add(nodeId)

      const neighbors = adjacency.get(nodeId) || []
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor)) return true
        } else if (recursionStack.has(neighbor)) {
          return true
        }
      }

      recursionStack.delete(nodeId)
      return false
    }

    for (const nodeId of this._nodes.keys()) {
      if (!visited.has(nodeId)) {
        if (dfs(nodeId)) return true
      }
    }

    return false
  }

  private detectCycles(maxCycles: number = 20): string[][] {
    const cycles: string[][] = []
    const visited = new Set<string>()
    const recursionStack = new Set<string>()
    const path: string[] = []

    const adjacency = this.buildAdjacencyList()

    const dfs = (nodeId: string): boolean => {
      visited.add(nodeId)
      recursionStack.add(nodeId)
      path.push(nodeId)

      const neighbors = adjacency.get(nodeId) || []
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor)) return true
        } else if (recursionStack.has(neighbor)) {
          const cycleStartIndex = path.indexOf(neighbor)
          const cycle = path.slice(cycleStartIndex)
          cycles.push([...cycle, neighbor])
          if (cycles.length >= maxCycles) return true
        }
      }

      path.pop()
      recursionStack.delete(nodeId)
      return false
    }

    for (const nodeId of this._nodes.keys()) {
      if (!visited.has(nodeId)) {
        if (dfs(nodeId)) break
      }
    }

    return cycles
  }

  private findStronglyConnectedComponents(): string[][] {
    const sccs: string[][] = []
    const indices = new Map<string, number>()
    const lowLinks = new Map<string, number>()
    const onStack = new Set<string>()
    const stack: string[] = []
    let index = 0

    const adjacency = this.buildAdjacencyList()

    const strongConnect = (nodeId: string): void => {
      indices.set(nodeId, index)
      lowLinks.set(nodeId, index)
      index++
      stack.push(nodeId)
      onStack.add(nodeId)

      const neighbors = adjacency.get(nodeId) || []
      for (const neighbor of neighbors) {
        if (!indices.has(neighbor)) {
          strongConnect(neighbor)
          lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, lowLinks.get(neighbor)!))
        } else if (onStack.has(neighbor)) {
          lowLinks.set(nodeId, Math.min(lowLinks.get(nodeId)!, indices.get(neighbor)!))
        }
      }

      if (lowLinks.get(nodeId) === indices.get(nodeId)) {
        const component: string[] = []
        let w: string
        do {
          w = stack.pop()!
          onStack.delete(w)
          component.push(w)
        } while (w !== nodeId)
        if (
          component.length > 1 ||
          (component.length === 1 && this.hasEdge(component[0], component[0]))
        ) {
          sccs.push(component)
        }
      }
    }

    for (const nodeId of this._nodes.keys()) {
      if (!indices.has(nodeId)) {
        strongConnect(nodeId)
      }
    }

    return sccs
  }

  private buildAdjacencyList(): Map<string, string[]> {
    const adjacency = new Map<string, string[]>()
    for (const node of this._nodes.values()) {
      adjacency.set(node.id.toString(), [])
    }
    for (const edge of this._edges.values()) {
      const direction = edge.style?.arrowDirection || 'to-target'
      const source = edge.source
      const target = edge.target

      if (direction === 'to-target' || direction === 'both') {
        const neighbors = adjacency.get(source)
        if (neighbors) {
          neighbors.push(target)
        }
      }

      if (direction === 'to-source' || direction === 'both') {
        const neighbors = adjacency.get(target)
        if (neighbors) {
          neighbors.push(source)
        }
      }
    }
    return adjacency
  }

  private hasEdge(source: string, target: string): boolean {
    for (const edge of this._edges.values()) {
      if (edge.source === source && edge.target === target) {
        return true
      }
    }
    return false
  }

  private canReach(from: string, to: string): boolean {
    if (from === to) return true

    const visited = new Set<string>()
    const queue: string[] = [from]

    while (queue.length > 0) {
      const current = queue.shift()!
      if (current === to) return true
      if (visited.has(current)) continue
      visited.add(current)

      for (const edge of this._edges.values()) {
        if (edge.source === current && !visited.has(edge.target)) {
          queue.push(edge.target)
        }
      }
    }

    return false
  }

  // ===========================================================================
  // Cleanup
  // ===========================================================================

  destroy(): void {
    this.detachRepository()
    this._eventListeners.clear()
    this._changeListeners.clear()
  }
}
