/**
 * Collaborative Diagram Service
 *
 * Extends DiagramService with real-time collaboration support via IGraphStateRepository.
 * This service coordinates between the domain (GraphDocument) and persistence layer (repository),
 * keeping the domain model pure and free of infrastructure concerns.
 *
 * Key responsibilities:
 * - Coordinate domain operations with repository persistence
 * - Handle real-time sync from repository changes (remote updates, undo/redo)
 * - Provide undo/redo via repository's UndoManager
 * - Emit domain events for plugins/audit
 */

import { GraphNode, GraphEdge } from '../../../../core/graphSchema'
import { EventFactory } from '../../domain/events/EventFactory'
import { Edge } from '../../domain/models/Edge'
import { GraphDocument } from '../../domain/models/GraphDocument'
import { Node } from '../../domain/models/Node'
import { NodeData } from '../../domain/models/NodeData'
import { Position } from '../../domain/models/Position'
import { DomainError, DomainErrors } from '../../domain/shared/DomainError'
import { NodeId, EdgeId } from '../../domain/shared/EntityId'
import { Result } from '../../domain/shared/Result'
import { GraphDocumentMapper } from '../../infrastructure/mappers/GraphDocumentMapper'
import {
  AddEdgeCommand,
  AddEdgeCommandOutcome,
  AddNodeCommand,
  AddNodeCommandOutcome,
  ChangeNodeTypeCommand,
  ChangeNodeTypeCommandOutcome,
  CommandAcceptedOutcome,
  CommandRejectedOutcome,
  CreateGroupWithChildrenCommand,
  CreateGroupWithChildrenCommandOutcome,
  GraphCommandOutcome,
  GraphCommandType,
  GraphMutationCommand,
  mapDomainErrorToReasonCodeForCommand,
  MoveNodeCommand,
  MoveNodeCommandOutcome,
  RelabelEdgeCommand,
  RelabelEdgeCommandOutcome,
  RenameNodeCommand,
  RenameNodeCommandOutcome,
  ReparentNodeCommand,
  ReparentNodeCommandOutcome,
  RemoveEdgeCommand,
  RemoveEdgeCommandOutcome,
  RemoveNodesCommand,
  RemoveNodesCommandOutcome,
  RestyleEdgeCommand,
  RestyleEdgeCommandOutcome,
  SetEdgeHandlesCommand,
  SetEdgeHandlesCommandOutcome,
  SetNodeDataCommand,
  SetNodeDataCommandOutcome,
  UpdateEdgePatch,
  UpdateNodePatch,
} from '../protocol'

import type { TGraphDoc, TGraphNode, TGraphEdge, TTheme } from '../../../../core/graphSchema'
import type {
  IGraphStateRepository,
  RepositoryChange,
} from '../../domain/repositories/IGraphStateRepository'

type Subscriber = () => void
type DomainEventListener = (event: { type: string; payload: unknown }) => void

export interface CollaborativeDiagramServiceOptions {
  /** If true, push existing document state to repository on connect */
  migrateExistingState?: boolean
  /** If true, clear repository before pushing state (replaces content) */
  overwrite?: boolean
}

/**
 * Service that coordinates between GraphDocument (domain) and IGraphStateRepository (persistence).
 * Replaces the Active Record pattern (doc.attachRepository) with proper separation of concerns.
 */
export class CollaborativeDiagramService {
  private document: GraphDocument
  private repository: IGraphStateRepository | null = null
  private repositoryUnsubscribe: (() => void) | null = null

  private subscribers: Set<Subscriber> = new Set()
  private domainEventListeners: Set<DomainEventListener> = new Set()
  private version = 0

  constructor(document: GraphDocument) {
    this.document = document
  }

  // ===========================================================================
  // Repository Connection (Application Layer responsibility)
  // ===========================================================================

  /**
   * Connect to a state repository for real-time persistence.
   * This is an application-layer concern, not domain.
   */
  connect(repository: IGraphStateRepository, options?: CollaborativeDiagramServiceOptions): void {
    // Disconnect any existing repository
    this.disconnect()

    this.repository = repository

    if (options?.overwrite) {
      // Clear + push BEFORE subscribing. Otherwise clear() notifies and
      // syncFromRepository() can wipe the in-memory document we are replacing with.
      repository.clear()
      this.pushStateToRepository()
      repository.getUndoRedoManager().clear()
      this.repositoryUnsubscribe = repository.onChange((change) => {
        this.handleRepositoryChange(change)
      })
      return
    }

    // Subscribe to repository changes (remote updates, undo/redo)
    this.repositoryUnsubscribe = repository.onChange((change) => {
      this.handleRepositoryChange(change)
    })

    if (options?.migrateExistingState) {
      // Push existing document state to repository (Initialization mode)
      this.pushStateToRepository()
      // Clear undo stack after migration
      repository.getUndoRedoManager().clear()
    } else {
      // Sync from repository state
      this.syncFromRepository()
    }
  }

  /**
   * Disconnect from repository
   */
  disconnect(): void {
    if (this.repositoryUnsubscribe) {
      this.repositoryUnsubscribe()
      this.repositoryUnsubscribe = null
    }
    this.repository = null
  }

  /**
   * Check if connected to a repository
   */
  get isConnected(): boolean {
    return this.repository !== null
  }

  /**
   * Get the underlying repository (for advanced use cases)
   */
  getRepository(): IGraphStateRepository | null {
    return this.repository
  }

  // ===========================================================================
  // Subscription
  // ===========================================================================

  subscribe(callback: Subscriber): () => void {
    this.subscribers.add(callback)
    return () => this.subscribers.delete(callback)
  }

  onDomainEvent(listener: DomainEventListener): () => void {
    this.domainEventListeners.add(listener)
    return () => this.domainEventListeners.delete(listener)
  }

  getVersion(): number {
    return this.version
  }

  private notify(): void {
    this.version++
    this.subscribers.forEach((cb) => cb())
  }

  private emitDomainEvent(type: string, payload: unknown): void {
    const event = { type, payload }
    this.domainEventListeners.forEach((listener) => {
      try {
        listener(event)
      } catch (e) {
        console.error('Domain event listener error:', e)
      }
    })
  }

  // ===========================================================================
  // Read Operations
  // ===========================================================================

  getDocument(): TGraphDoc {
    return GraphDocumentMapper.toDTO(this.document)
  }

  getDomainDocument(): GraphDocument {
    return this.document
  }

  getTitle(): string {
    return this.document.title
  }

  getTheme(): TTheme {
    return this.document.theme
  }

  getNodes(): TGraphNode[] {
    return this.document.nodes.map((node) => ({
      id: node.id.toString(),
      type: node.type,
      label: node.label,
      position: node.position.toDTO(),
      data: node.data.toDTO(),
      parentId: node.parentId,
    }))
  }

  getEdges(): TGraphEdge[] {
    return this.document.edges.map((edge) => ({
      id: edge.id.toString(),
      source: edge.source,
      target: edge.target,
      label: edge.label,
      style: edge.style,
    }))
  }

  // ===========================================================================
  // Write Operations (coordinated with repository)
  // ===========================================================================

  setDocument(doc: GraphDocument): void {
    this.document = doc
    if (this.repository) {
      this.pushStateToRepository()
    }
    this.notify()
  }

  updateTitle(title: string): void {
    this.document.title = title
    if (this.repository) {
      this.repository.updateMetadata({ title })
    }
    this.emitDomainEvent('TITLE_UPDATED', { title })
    this.notify()
  }

  updateTheme(theme: TTheme): void {
    this.document.theme = theme
    if (this.repository) {
      this.repository.updateMetadata({ theme })
    }
    this.emitDomainEvent('THEME_UPDATED', { theme })
    this.notify()
  }

  addNode(nodeProps: {
    id?: string
    position: { x: number; y: number }
    data?: unknown
    type?: string
    label?: string
  }): Result<void, DomainError> {
    const posRes = Position.create(nodeProps.position.x, nodeProps.position.y)
    if (posRes.isFailure()) {
      return Result.fail(posRes.getError())
    }

    const nodeRes = Node.create({
      id: nodeProps.id,
      type: nodeProps.type || 'box',
      label: nodeProps.label || '',
      position: posRes.getValue(),
      data: NodeData.fromRaw(nodeProps.data),
    })

    if (nodeRes.isFailure()) {
      return Result.fail(DomainErrors.internalError(nodeRes.getError()))
    }

    const node = nodeRes.getValue()
    const nodeId = node.id.toString()

    // Check for duplicates
    if (this.repository) {
      if (this.repository.hasNode(nodeId)) {
        return Result.fail(DomainErrors.nodeAlreadyExists(nodeId))
      }
    } else if (this.document._nodes.has(nodeId)) {
      return Result.fail(DomainErrors.nodeAlreadyExists(nodeId))
    }

    // Persist to repository if connected
    if (this.repository) {
      const dto = GraphDocumentMapper.nodeToDTO(node)
      // Validate structure before persisting
      const validated = GraphNode.safeParse(dto)
      if (!validated.success) {
        return Result.fail(DomainErrors.internalError(validated.error.message))
      }
      this.repository.saveNode(validated.data)
    }

    // Apply to domain (for legacy event sourcing if no repository)
    if (!this.repository) {
      const result = this.document.addNode(node)
      if (result.isFailure()) return result
    }

    // Emit domain event for plugins
    const event = EventFactory.nodeCreated(node)
    this.emitDomainEvent('NODE_CREATED', { node: GraphDocumentMapper.nodeToDTO(node) })

    // Record in local document history for UI visibility
    // We construct the domain event for the log even though persistence is handled by repo
    this.document.recordEvent(event)
    if (this.repository) {
      this.repository.saveEvent(event)
    }

    this.notify()
    return Result.ok()
  }

  removeNode(nodeId: string): Result<void, DomainError> {
    return this.removeNodes([nodeId])
  }

  removeNodes(nodeIds: string[]): Result<void, DomainError> {
    if (this.repository) {
      const snapshot = this.repository.getSnapshot()

      this.repository.batch(() => {
        // Remove edges connected to these nodes first
        for (const [edgeId, edge] of snapshot.edges) {
          if (nodeIds.includes(edge.source) || nodeIds.includes(edge.target)) {
            this.repository!.removeEdge(edgeId)
            this.emitDomainEvent('EDGE_REMOVED', { edgeId })
          }
        }
        // Remove nodes
        for (const id of nodeIds) {
          if (snapshot.nodes.has(id)) {
            this.repository!.removeNode(id)
            this.emitDomainEvent('NODE_REMOVED', { nodeId: id })
          }
        }
      })

      this.notify()

      // Record events for log visibility
      // Note: edgesToRemove would track exactly what was removed based on snapshot
      // Here we approximate for the log by just recording node removals
      const _edgesToRemove = new Set<string>() // Prefixed as informational, not actively used yet
      for (const id of nodeIds) {
        const event = EventFactory.nodeRemoved(id)
        this.document.recordEvent(event)
        this.repository.saveEvent(event)
      }

      return Result.ok()
    }

    // Legacy mode - delegate to domain
    const result = this.document.removeNodes(nodeIds)
    if (result.isSuccess()) {
      nodeIds.forEach((id) => this.emitDomainEvent('NODE_REMOVED', { nodeId: id }))
      this.notify()
    }
    return result
  }

  updateNode(nodeId: string, patch: UpdateNodePatch): Result<void, DomainError> {
    if (this.repository) {
      const existingDTO = this.repository.getNode(nodeId)
      if (!existingDTO) {
        return Result.fail(DomainErrors.nodeNotFound(nodeId))
      }

      const patchData = patch.data as Record<string, unknown> | undefined
      const hasExplicitKindOverride =
        patchData !== undefined && Object.prototype.hasOwnProperty.call(patchData, 'kind')
      const mergedData: TGraphNode['data'] = {
        ...existingDTO.data,
        ...(patchData ?? {}),
      }
      if (patch.type !== undefined && !hasExplicitKindOverride) {
        mergedData.kind = patch.type
      }

      const updatedDTO: TGraphNode = {
        ...existingDTO,
        type: patch.type ?? existingDTO.type,
        label: patch.label ?? existingDTO.label,
        data: mergedData,
        position: patch.position ?? existingDTO.position,
        parentId: patch.parentId === null ? undefined : (patch.parentId ?? existingDTO.parentId),
      }

      const result = GraphNode.safeParse(updatedDTO)
      if (!result.success) {
        return Result.fail(DomainErrors.internalError(result.error.message))
      }

      this.repository.saveNode(result.data)

      if (patch.label !== undefined) {
        const event = EventFactory.nodeLabelUpdated(nodeId, patch.label)
        this.emitDomainEvent('NODE_LABEL_UPDATED', { nodeId, label: patch.label })
        this.document.recordEvent(event)
      }
      if (patch.data) {
        const event = EventFactory.nodeDataUpdated(nodeId, patch.data)
        this.emitDomainEvent('NODE_DATA_UPDATED', { nodeId, data: patch.data })
        this.document.recordEvent(event)
      }
      if (patch.type !== undefined && patch.type !== existingDTO.type) {
        this.emitDomainEvent('NODE_TYPE_UPDATED', { nodeId, type: patch.type })
      }
      if (patch.position) {
        const event = EventFactory.nodeMoved(
          nodeId,
          Position.create(patch.position.x, patch.position.y).getValue()
        )
        this.emitDomainEvent('NODE_MOVED', { nodeId, position: patch.position })
        this.document.recordEvent(event)
        this.repository.saveEvent(event)
      }
      if (patch.parentId !== undefined) {
        this.emitDomainEvent('NODE_PARENT_UPDATED', { nodeId, parentId: patch.parentId })
      }

      // Sync immediately to update domain state (e.g. parentId)
      this.syncFromRepository()

      this.notify()
      return Result.ok()
    }

    // Legacy mode - only supports label and data
    const result = this.document.updateNode(nodeId, {
      label: patch.label,
      data: patch.data as Record<string, unknown>,
    })
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  executeAddNodeCommand(command: AddNodeCommand): AddNodeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.addNode(command.payload)
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeRenameNodeCommand(command: RenameNodeCommand): RenameNodeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateNode(command.payload.nodeId, { label: command.payload.label })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeMoveNodeCommand(command: MoveNodeCommand): MoveNodeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.moveNode(
      command.payload.nodeId,
      command.payload.position.x,
      command.payload.position.y
    )
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeReparentNodeCommand(command: ReparentNodeCommand): ReparentNodeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateNode(command.payload.nodeId, {
      parentId: command.payload.parentId,
      position: command.payload.position,
    })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeChangeNodeTypeCommand(command: ChangeNodeTypeCommand): ChangeNodeTypeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateNode(command.payload.nodeId, { type: command.payload.type })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeSetNodeDataCommand(command: SetNodeDataCommand): SetNodeDataCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateNode(command.payload.nodeId, { data: command.payload.data })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeCreateGroupWithChildrenCommand(
    command: CreateGroupWithChildrenCommand
  ): CreateGroupWithChildrenCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    if (command.payload.childUpdates.length === 0) {
      const error = DomainErrors.customValidation(
        'CreateGroupWithChildren command requires at least one child update'
      )
      return this.buildRejectedCommandOutcome(command, error)
    }

    const result = this.createGroupWithChildren(
      command.payload.groupProps,
      command.payload.childUpdates
    )
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeRemoveNodesCommand(command: RemoveNodesCommand): RemoveNodesCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    if (command.payload.nodeIds.length === 0) {
      const error = DomainErrors.customValidation(
        'RemoveNodes command requires at least one nodeId'
      )
      return this.buildRejectedCommandOutcome(command, error)
    }

    const result = this.removeNodes(command.payload.nodeIds)
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeAddEdgeCommand(command: AddEdgeCommand): AddEdgeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.addEdge(command.payload.source, command.payload.target, command.payload.id)
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeRelabelEdgeCommand(command: RelabelEdgeCommand): RelabelEdgeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateEdge(command.payload.edgeId, { label: command.payload.label })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeRestyleEdgeCommand(command: RestyleEdgeCommand): RestyleEdgeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    if (!this.hasEdgeStyleChanges(command.payload.style)) {
      const error = DomainErrors.customValidation(
        'RestyleEdge command requires at least one style field'
      )
      return this.buildRejectedCommandOutcome(command, error)
    }

    const result = this.updateEdge(command.payload.edgeId, { style: command.payload.style })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeSetEdgeHandlesCommand(command: SetEdgeHandlesCommand): SetEdgeHandlesCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.updateEdge(command.payload.edgeId, {
      sourceHandle: command.payload.sourceHandle,
      targetHandle: command.payload.targetHandle,
    })
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeRemoveEdgeCommand(command: RemoveEdgeCommand): RemoveEdgeCommandOutcome {
    const staleOutcome = this.validateCommandBaseVersion(command)
    if (staleOutcome) {
      return staleOutcome
    }

    const result = this.removeEdge(command.payload.edgeId)
    if (result.isSuccess()) {
      return this.buildAcceptedCommandOutcome(command)
    }

    return this.buildRejectedCommandOutcome(command, result.getError())
  }

  executeGraphCommand(command: GraphMutationCommand): GraphCommandOutcome {
    if (command.type === 'AddNode') {
      return this.executeAddNodeCommand(command)
    }

    if (command.type === 'RenameNode') {
      return this.executeRenameNodeCommand(command)
    }

    if (command.type === 'MoveNode') {
      return this.executeMoveNodeCommand(command)
    }

    if (command.type === 'ReparentNode') {
      return this.executeReparentNodeCommand(command)
    }

    if (command.type === 'ChangeNodeType') {
      return this.executeChangeNodeTypeCommand(command)
    }

    if (command.type === 'SetNodeData') {
      return this.executeSetNodeDataCommand(command)
    }

    if (command.type === 'CreateGroupWithChildren') {
      return this.executeCreateGroupWithChildrenCommand(command)
    }

    if (command.type === 'RemoveNodes') {
      return this.executeRemoveNodesCommand(command)
    }

    if (command.type === 'AddEdge') {
      return this.executeAddEdgeCommand(command)
    }

    if (command.type === 'RelabelEdge') {
      return this.executeRelabelEdgeCommand(command)
    }

    if (command.type === 'RestyleEdge') {
      return this.executeRestyleEdgeCommand(command)
    }

    if (command.type === 'SetEdgeHandles') {
      return this.executeSetEdgeHandlesCommand(command)
    }

    return this.executeRemoveEdgeCommand(command)
  }

  private hasEdgeStyleChanges(style: NonNullable<UpdateEdgePatch['style']>): boolean {
    return (
      style.dashed !== undefined ||
      style.animated !== undefined ||
      style.color !== undefined ||
      style.width !== undefined ||
      style.type !== undefined ||
      style.arrowDirection !== undefined
    )
  }

  private validateCommandBaseVersion<TType extends GraphCommandType>(command: {
    commandId: string
    baseVersion: number
    type: TType
  }): CommandRejectedOutcome<TType> | null {
    const currentVersion = this.getVersion()
    if (command.baseVersion === currentVersion) {
      return null
    }

    const staleBaseVersionError = DomainErrors.staleBaseVersion(command.baseVersion, currentVersion)
    return this.buildRejectedCommandOutcome(command, staleBaseVersionError)
  }

  private buildAcceptedCommandOutcome<TType extends GraphCommandType>(command: {
    commandId: string
    type: TType
  }): CommandAcceptedOutcome<TType> {
    return {
      status: 'accepted',
      commandId: command.commandId,
      commandType: command.type,
      documentVersion: this.getVersion(),
    }
  }

  private buildRejectedCommandOutcome<TType extends GraphCommandType>(
    command: { commandId: string; type: TType },
    error: DomainError
  ): CommandRejectedOutcome<TType> {
    return {
      status: 'rejected',
      commandId: command.commandId,
      commandType: command.type,
      documentVersion: this.getVersion(),
      reasonCode: mapDomainErrorToReasonCodeForCommand(command.type, error),
      error,
    }
  }

  /**
   * Batch update multiple nodes atomically.
   * This prevents intermediate render states when updating multiple nodes at once
   * (e.g., when creating a group and reparenting children).
   */
  batchUpdateNodes(
    updates: Array<{
      nodeId: string
      patch: UpdateNodePatch
    }>
  ): Result<void, DomainError> {
    if (!this.repository) {
      // Legacy mode: update one by one
      for (const update of updates) {
        const result = this.updateNode(update.nodeId, update.patch)
        if (result.isFailure()) return result
      }
      return Result.ok()
    }

    const validatedUpdates: Array<{
      nodeId: string
      patch: UpdateNodePatch
      dto: TGraphNode
    }> = []

    for (const update of updates) {
      const existingDTO = this.repository.getNode(update.nodeId)
      if (!existingDTO) {
        return Result.fail(DomainErrors.nodeNotFound(update.nodeId))
      }

      const updatedDTO: TGraphNode = {
        ...existingDTO,
        label: update.patch.label ?? existingDTO.label,
        data: update.patch.data ? { ...existingDTO.data, ...update.patch.data } : existingDTO.data,
        position: update.patch.position ?? existingDTO.position,
        parentId:
          update.patch.parentId === null
            ? undefined
            : (update.patch.parentId ?? existingDTO.parentId),
      }

      const parsed = GraphNode.safeParse(updatedDTO)
      if (!parsed.success) {
        return Result.fail(DomainErrors.internalError(parsed.error.message))
      }

      validatedUpdates.push({ nodeId: update.nodeId, patch: update.patch, dto: parsed.data })
    }

    // Batch all repository updates in a single transaction
    this.repository.batch(() => {
      validatedUpdates.forEach((update) => {
        this.repository!.saveNode(update.dto)
      })
    })

    validatedUpdates.forEach((update) => {
      if (update.patch.label !== undefined) {
        const event = EventFactory.nodeLabelUpdated(update.nodeId, update.patch.label)
        this.emitDomainEvent('NODE_LABEL_UPDATED', {
          nodeId: update.nodeId,
          label: update.patch.label,
        })
        this.document.recordEvent(event)
      }

      if (update.patch.data) {
        const event = EventFactory.nodeDataUpdated(update.nodeId, update.patch.data)
        this.emitDomainEvent('NODE_DATA_UPDATED', {
          nodeId: update.nodeId,
          data: update.patch.data,
        })
        this.document.recordEvent(event)
      }

      if (update.patch.position) {
        const position = Position.create(update.patch.position.x, update.patch.position.y)
        if (position.isSuccess()) {
          const event = EventFactory.nodeMoved(update.nodeId, position.getValue())
          this.emitDomainEvent('NODE_MOVED', {
            nodeId: update.nodeId,
            position: update.patch.position,
          })
          this.document.recordEvent(event)
          this.repository!.saveEvent(event)
        }
      }

      if (update.patch.parentId !== undefined) {
        this.emitDomainEvent('NODE_PARENT_UPDATED', {
          nodeId: update.nodeId,
          parentId: update.patch.parentId,
        })
      }
    })

    // Single sync and notify after all updates
    this.syncFromRepository()
    this.notify()

    return Result.ok()
  }

  /**
   * Create a group node and reparent children atomically.
   * This prevents the two-phase render issue where React Flow receives
   * children with parentId before the group exists in its internal state.
   */
  createGroupWithChildren(
    groupProps: {
      id: string
      position: { x: number; y: number }
      data?: unknown
      type?: string
      label?: string
      parentId?: string
    },
    childUpdates: Array<{
      nodeId: string
      position: { x: number; y: number }
    }>
  ): Result<void, DomainError> {
    if (!this.repository) {
      // Legacy mode: use separate operations
      const addResult = this.addNode(groupProps)
      if (addResult.isFailure()) return addResult

      for (const child of childUpdates) {
        const updateResult = this.updateNode(child.nodeId, {
          parentId: groupProps.id,
          position: child.position,
        })
        if (updateResult.isFailure()) return updateResult
      }
      return Result.ok()
    }

    // Validate and create group node
    const posRes = Position.create(groupProps.position.x, groupProps.position.y)
    if (posRes.isFailure()) {
      return Result.fail(posRes.getError())
    }

    const nodeRes = Node.create({
      id: groupProps.id,
      type: groupProps.type || 'group',
      label: groupProps.label || '',
      position: posRes.getValue(),
      data: NodeData.fromRaw(groupProps.data),
      parentId: groupProps.parentId,
    })

    if (nodeRes.isFailure()) {
      return Result.fail(DomainErrors.internalError(nodeRes.getError()))
    }

    const groupNode = nodeRes.getValue()
    const groupDTO = GraphDocumentMapper.nodeToDTO(groupNode)
    const validatedGroup = GraphNode.safeParse(groupDTO)
    if (!validatedGroup.success) {
      return Result.fail(DomainErrors.internalError(validatedGroup.error.message))
    }

    const validatedChildren: Array<{
      nodeId: string
      position: { x: number; y: number }
      dto: TGraphNode
    }> = []

    for (const child of childUpdates) {
      const existingDTO = this.repository.getNode(child.nodeId)
      if (!existingDTO) {
        return Result.fail(DomainErrors.nodeNotFound(child.nodeId))
      }

      const updatedDTO: TGraphNode = {
        ...existingDTO,
        parentId: groupProps.id,
        position: child.position,
      }

      const parsed = GraphNode.safeParse(updatedDTO)
      if (!parsed.success) {
        return Result.fail(DomainErrors.internalError(parsed.error.message))
      }

      validatedChildren.push({ nodeId: child.nodeId, position: child.position, dto: parsed.data })
    }

    // Batch ALL operations: group creation + child updates
    this.repository.batch(() => {
      // 1. Create the group node
      this.repository!.saveNode(validatedGroup.data)

      // 2. Update all children with new parentId and position
      validatedChildren.forEach((child) => {
        this.repository!.saveNode(child.dto)
      })
    })

    // Single sync and notify after ALL changes
    this.syncFromRepository()

    // Emit domain events
    const event = EventFactory.nodeCreated(groupNode)
    this.emitDomainEvent('NODE_CREATED', { node: groupDTO })
    this.document.recordEvent(event)
    this.repository.saveEvent(event)

    validatedChildren.forEach((child) => {
      this.emitDomainEvent('NODE_PARENT_UPDATED', { nodeId: child.nodeId, parentId: groupProps.id })

      const position = Position.create(child.position.x, child.position.y)
      if (position.isSuccess()) {
        const moved = EventFactory.nodeMoved(child.nodeId, position.getValue())
        this.emitDomainEvent('NODE_MOVED', { nodeId: child.nodeId, position: child.position })
        this.document.recordEvent(moved)
        this.repository!.saveEvent(moved)
      }
    })

    this.notify()
    return Result.ok()
  }

  moveNode(nodeId: string, x: number, y: number): Result<void, DomainError> {
    if (this.repository) {
      const existingDTO = this.repository.getNode(nodeId)
      if (!existingDTO) {
        return Result.fail(DomainErrors.nodeNotFound(nodeId))
      }

      this.repository.saveNode({
        ...existingDTO,
        position: { x, y },
      })

      this.emitDomainEvent('NODE_MOVED', { nodeId, position: { x, y } })

      const event = EventFactory.nodeMoved(nodeId, Position.create(x, y).getValue())
      this.document.recordEvent(event)
      this.repository.saveEvent(event)

      this.notify()
      return Result.ok()
    }

    // Legacy mode
    const nodeIdRes = NodeId.fromString(nodeId)
    if (nodeIdRes.isFailure()) {
      return Result.fail(nodeIdRes.getError())
    }

    const result = this.document.moveNode(nodeIdRes.getValue(), { x, y })
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  addEdge(source: string, target: string, id?: string): Result<void, DomainError> {
    const edgeId = id ? EdgeId.fromString(id).getValue() : EdgeId.create()

    // Validate source/target exist
    if (this.repository) {
      if (this.repository.hasEdge(edgeId.toString())) {
        return Result.fail(DomainErrors.edgeAlreadyExists(edgeId.toString()))
      }
      if (!this.repository.hasNode(source)) {
        return Result.fail(DomainErrors.nodeNotFound(source))
      }
      if (!this.repository.hasNode(target)) {
        return Result.fail(DomainErrors.nodeNotFound(target))
      }

      const dto: TGraphEdge = {
        id: edgeId.toString(),
        source,
        target,
      }

      const result = GraphEdge.safeParse(dto)
      if (!result.success) {
        return Result.fail(DomainErrors.internalError(result.error.message))
      }

      this.repository.saveEdge(result.data)

      const event = EventFactory.edgeCreated(
        new Edge(edgeId, source, target) // Reconstruct transient edge object for event
      )
      this.emitDomainEvent('EDGE_CREATED', { edge: dto })
      this.document.recordEvent(event)
      this.repository.saveEvent(event)

      this.notify()
      return Result.ok()
    }

    // Legacy mode
    const edge = new Edge(edgeId, source, target)
    const result = this.document.addEdge(edge)
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  removeEdge(edgeId: string): Result<void, DomainError> {
    if (this.repository) {
      if (!this.repository.hasEdge(edgeId)) {
        return Result.fail(DomainErrors.edgeNotFound(edgeId))
      }

      this.repository.removeEdge(edgeId)
      this.emitDomainEvent('EDGE_REMOVED', { edgeId })
      const event = EventFactory.edgeRemoved(edgeId)
      this.document.recordEvent(event)
      this.repository.saveEvent(event)

      this.notify()
      return Result.ok()
    }

    // Legacy mode
    const result = this.document.removeEdge({ toString: () => edgeId })
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  updateEdge(edgeId: string, patch: UpdateEdgePatch): Result<void, DomainError> {
    if (this.repository) {
      const existingDTO = this.repository.getEdge(edgeId)
      if (!existingDTO) {
        return Result.fail(DomainErrors.edgeNotFound(edgeId))
      }

      const updatedDTO: TGraphEdge = {
        ...existingDTO,
        label: patch.label ?? existingDTO.label,
        style: patch.style ? { ...existingDTO.style, ...patch.style } : existingDTO.style,
        sourceHandle: patch.sourceHandle ?? existingDTO.sourceHandle,
        targetHandle: patch.targetHandle ?? existingDTO.targetHandle,
      }

      const result = GraphEdge.safeParse(updatedDTO)
      if (!result.success) {
        return Result.fail(DomainErrors.internalError(result.error.message))
      }

      this.repository.saveEdge(result.data)

      if (patch.label !== undefined) {
        const event = EventFactory.edgeLabelUpdated(edgeId, patch.label)
        this.emitDomainEvent('EDGE_LABEL_UPDATED', { edgeId, label: patch.label })
        this.document.recordEvent(event)
      }
      if (patch.style) {
        const event = EventFactory.edgeStyleUpdated(edgeId, patch.style)
        this.emitDomainEvent('EDGE_STYLE_UPDATED', { edgeId, style: patch.style })
        this.document.recordEvent(event)
        this.repository.saveEvent(event)
      }
      if (patch.sourceHandle !== undefined || patch.targetHandle !== undefined) {
        // TODO: Create specific event or recycle existing?
        // For now, implicit update.
      }
      // Sync domain state so cycle detection etc. sees the updated edge
      this.syncFromRepository()

      this.notify()
      return Result.ok()
    }

    // Legacy mode
    const result = this.document.updateEdge(edgeId, patch)
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  applyLayout(
    positions: { nodeId: string; x: number; y: number }[],
    edgeUpdates: Record<
      string,
      {
        sourceHandle: string
        targetHandle: string
        pathType: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
      }
    >
  ): Result<void, DomainError> {
    if (this.repository) {
      const restyledEdges: Array<{
        edgeId: string
        pathType: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
      }> = []

      this.repository.batch(() => {
        for (const pos of positions) {
          const existingDTO = this.repository!.getNode(pos.nodeId)
          if (existingDTO) {
            this.repository!.saveNode({
              ...existingDTO,
              position: { x: pos.x, y: pos.y },
            })
          }
        }

        Object.entries(edgeUpdates).forEach(([edgeId, update]) => {
          const existingDTO = this.repository!.getEdge(edgeId)
          if (!existingDTO) return

          if (existingDTO.style?.type !== update.pathType) {
            restyledEdges.push({ edgeId, pathType: update.pathType })
          }

          this.repository!.saveEdge({
            ...existingDTO,
            sourceHandle: update.sourceHandle,
            style: { ...existingDTO.style, type: update.pathType },
            targetHandle: update.targetHandle,
          })
        })
      })

      this.syncFromRepository()
      this.notify()

      // Record events for log visibility
      for (const pos of positions) {
        const event = EventFactory.nodeMoved(pos.nodeId, Position.create(pos.x, pos.y).getValue())
        this.document.recordEvent(event)
        this.repository.saveEvent(event)
      }
      for (const { edgeId, pathType } of restyledEdges) {
        const event = EventFactory.edgeStyleUpdated(edgeId, { type: pathType })
        this.document.recordEvent(event)
        this.repository.saveEvent(event)
      }

      return Result.ok()
    }

    // Legacy mode
    const result = this.document.applyLayout(positions)
    if (result.isSuccess()) {
      for (const [edgeId, update] of Object.entries(edgeUpdates)) {
        const styleResult = this.document.updateEdge(edgeId, { style: { type: update.pathType } })
        if (styleResult.isFailure()) return styleResult
      }
      this.notify()
    }
    return result
  }

  updateConfiguration(config: unknown): Result<void, DomainError> {
    const result = this.document.updateConfiguration(
      config as import('../../domain/models/GraphDocument').GraphConfiguration
    )
    if (result.isSuccess() && this.repository) {
      this.repository.updateMetadata({
        configuration: this.document.configuration as Record<string, unknown>,
      })
    }
    if (result.isSuccess()) {
      this.notify()
    }
    return result
  }

  // ===========================================================================
  // Undo/Redo
  // ===========================================================================

  canUndo(): boolean {
    if (this.repository) {
      return this.repository.getUndoRedoManager().canUndo()
    }
    return this.document.canUndo()
  }

  canRedo(): boolean {
    if (this.repository) {
      return this.repository.getUndoRedoManager().canRedo()
    }
    return this.document.canRedo()
  }

  undo(): boolean {
    if (this.repository) {
      this.repository.getUndoRedoManager().undo()
      // State will sync via onChange callback
      return true
    }

    const result = this.document.undo()
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  redo(): boolean {
    if (this.repository) {
      this.repository.getUndoRedoManager().redo()
      // State will sync via onChange callback
      return true
    }

    const result = this.document.redo()
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  jumpTo(index: number): boolean {
    if (this.repository) {
      // jumpTo not supported with repository - use undo/redo
      return false
    }

    const result = this.document.jumpTo(index)
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  getHistory() {
    return {
      events: this.document.events,
      currentIndex: this.document.events.length,
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
    }
  }

  // ===========================================================================
  // Graph Analysis (delegate to domain)
  // ===========================================================================

  isAcyclic(): boolean {
    return this.document.isAcyclic
  }

  getCycles(): string[][] {
    return this.document.cycles
  }

  getStronglyConnectedComponents(): string[][] {
    return this.document.stronglyConnectedComponents
  }

  getConstraints() {
    return this.document.constraints
  }

  wouldCreateCycle(sourceId: string, targetId: string): boolean {
    return this.document.wouldCreateCycle(sourceId, targetId)
  }

  // ===========================================================================
  // Private Helpers
  // ===========================================================================

  private pushStateToRepository(): void {
    if (!this.repository) return

    this.repository.batch(() => {
      // Push nodes
      for (const node of this.document.nodes) {
        const dto = GraphDocumentMapper.nodeToDTO(node)
        this.repository!.saveNode(dto)
      }
      // Push edges
      for (const edge of this.document.edges) {
        const dto = GraphDocumentMapper.edgeToDTO(edge)
        this.repository!.saveEdge(dto)
      }
      // Push metadata
      this.repository!.updateMetadata({
        title: this.document.title,
        theme: this.document.theme,
        configuration: this.document.configuration as Record<string, unknown>,
        typeDependencies: this.document.typeDependencies,
        extensions: this.document.extensions,
      })
    })
  }

  private syncFromRepository(): void {
    if (!this.repository) return

    const snapshot = this.repository.getSnapshot()
    const metadata = this.repository.getMetadata()

    // Clear and rebuild domain state using mapper
    this.document._nodes.clear()
    this.document._edges.clear()

    for (const [id, dto] of snapshot.nodes) {
      const node = GraphDocumentMapper.nodeToDomain(dto)
      if (node) {
        this.document._nodes.set(id, node)
      }
    }

    for (const [id, dto] of snapshot.edges) {
      const edge = GraphDocumentMapper.edgeToDomain(dto)
      if (edge) {
        this.document._edges.set(id, edge)
      }
    }

    this.document.title = metadata.title
    this.document.theme = metadata.theme as TTheme
    const config =
      metadata.configuration as import('../../domain/models/GraphDocument').GraphConfiguration
    if (config) {
      this.document.configuration = {
        ...(this.document.configuration || {}),
        ...config,
      }
    }
    this.document.typeDependencies = metadata.typeDependencies
    this.document.extensions = metadata.extensions

    if (snapshot.events) {
      this.document.replaceEvents(snapshot.events)
    }

    // Invalidate cycle cache since edges were rebuilt
    this.document.invalidateCycleCache()
  }

  private handleRepositoryChange(change: RepositoryChange): void {
    // Sync state from repository
    this.syncFromRepository()

    // Notify subscribers
    this.notify()

    // Emit appropriate domain events based on change origin
    if (change.origin === 'remote') {
      this.emitDomainEvent('REMOTE_CHANGE', {
        affectedNodeIds: change.affectedNodeIds,
        affectedEdgeIds: change.affectedEdgeIds,
      })
    } else if (change.origin === 'undo') {
      this.emitDomainEvent('UNDO_APPLIED', {})
    } else if (change.origin === 'redo') {
      this.emitDomainEvent('REDO_APPLIED', {})
    }
  }

  // ===========================================================================
  // Cleanup
  // ===========================================================================

  dispose(): void {
    this.disconnect()
    this.subscribers.clear()
    this.domainEventListeners.clear()
  }
}
