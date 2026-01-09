import {
  GraphDomainEvent,
  NodeCreatedEvent,
  NodeMovedEvent,
  NodeLabelUpdatedEvent,
  NodeDataUpdatedEvent,
  NodeRemovedEvent,
  EdgeCreatedEvent,
  EdgeRemovedEvent,
  EdgeLabelUpdatedEvent,
  EdgeStyleUpdatedEvent,
  TransactionEvent,
} from './GraphDomainEvent'
import { Edge } from '../models/Edge'
import { GraphDocument } from '../models/GraphDocument'
import { Node } from '../models/Node'
import { NodeData } from '../models/NodeData'
import { Position } from '../models/Position'
import { DomainError, DomainErrors } from '../shared/DomainError'
import { EdgeId } from '../shared/EntityId'
import { Result } from '../shared/Result'

export type ReducerFunction = (
  doc: GraphDocument,
  event: GraphDomainEvent
) => Result<void, DomainError>

export class EventHandlerRegistry {
  private reducers: Map<string, ReducerFunction> = new Map()

  constructor() {
    this.registerDefaults()
  }

  public register(eventType: string, reducer: ReducerFunction) {
    this.reducers.set(eventType, reducer)
  }

  public dispatch(doc: GraphDocument, event: GraphDomainEvent): Result<void, DomainError> {
    const reducer = this.reducers.get(event.type)
    if (!reducer) {
      // Ignore unknown events or fail?
      // For robustness, ignoring might be safer for forward compat,
      // but for strictness failure is better. Let's start strict.
      return Result.fail(
        DomainErrors.internalError(`No reducer registered for event type: ${event.type}`)
      )
    }
    return reducer(doc, event)
  }

  private registerDefaults() {
    this.register('NodeCreated', (doc, e) => this.handleNodeCreated(doc, e as NodeCreatedEvent))
    this.register('NodeMoved', (doc, e) => this.handleNodeMoved(doc, e as NodeMovedEvent))
    this.register('NodeLabelUpdated', (doc, e) =>
      this.handleNodeLabelUpdated(doc, e as NodeLabelUpdatedEvent)
    )
    this.register('NodeDataUpdated', (doc, e) =>
      this.handleNodeDataUpdated(doc, e as NodeDataUpdatedEvent)
    )
    this.register('NodeRemoved', (doc, e) => this.handleNodeRemoved(doc, e as NodeRemovedEvent))
    this.register('EdgeCreated', (doc, e) => this.handleEdgeCreated(doc, e as EdgeCreatedEvent))
    this.register('EdgeRemoved', (doc, e) => this.handleEdgeRemoved(doc, e as EdgeRemovedEvent))
    this.register('EdgeLabelUpdated', (doc, e) =>
      this.handleEdgeLabelUpdated(doc, e as EdgeLabelUpdatedEvent)
    )
    this.register('EdgeStyleUpdated', (doc, e) =>
      this.handleEdgeStyleUpdated(doc, e as EdgeStyleUpdatedEvent)
    )
    this.register('TransactionCommitted', (doc, e) =>
      this.handleTransaction(doc, e as TransactionEvent)
    )
  }

  // --- Reducers ---

  private handleNodeCreated(
    doc: GraphDocument,
    event: NodeCreatedEvent
  ): Result<void, DomainError> {
    const result = Node.restore({
      id: event.nodeId,
      type: event.nodeType,
      label: event.label,
      position: event.position,
      data: event.data,
    })

    if (result.isFailure()) {
      return Result.fail(result.getError())
    }

    // Apply the node creation to the document state without recording a new event.
    const node = result.getValue()
    doc._applyNodeCreated(node)
    return Result.ok()
  }

  private handleNodeMoved(doc: GraphDocument, event: NodeMovedEvent): Result<void, DomainError> {
    const posResult = Position.create(event.position.x, event.position.y)

    if (posResult.isFailure()) {
      return Result.fail(posResult.getError())
    }

    doc._applyNodeMoved(event.nodeId, posResult.getValue())
    return Result.ok()
  }

  private handleNodeLabelUpdated(
    doc: GraphDocument,
    event: NodeLabelUpdatedEvent
  ): Result<void, DomainError> {
    doc._applyNodeLabelUpdated(event.nodeId, event.label)
    return Result.ok()
  }

  private handleNodeDataUpdated(
    doc: GraphDocument,
    event: NodeDataUpdatedEvent
  ): Result<void, DomainError> {
    // Cast event.data to the expected shape - events store partial node data as unknown
    const newDataRes = NodeData.create(event.data as Record<string, unknown>)

    if (newDataRes.isFailure()) {
      return Result.fail(newDataRes.getError())
    }

    doc._applyNodeDataUpdated(event.nodeId, newDataRes.getValue())
    return Result.ok()
  }

  private handleNodeRemoved(
    doc: GraphDocument,
    event: NodeRemovedEvent
  ): Result<void, DomainError> {
    doc._applyNodeRemoved(event.nodeId)
    // Also clean up edges?
    // Event sourcing usually records EdgeRemoved events separately if they were removed.
    // But cascaded delete? If the command generated cascaded events, they are in the log.
    // So we strictly only do what the event says: remove the node.
    return Result.ok()
  }

  private handleEdgeCreated(
    doc: GraphDocument,
    event: EdgeCreatedEvent
  ): Result<void, DomainError> {
    const edgeIdRes = EdgeId.fromString(event.edgeId)
    if (edgeIdRes.isFailure()) return Result.fail(edgeIdRes.getError())

    const edge = new Edge(edgeIdRes.getValue(), event.sourceIds.source, event.sourceIds.target)
    doc._applyEdgeCreated(edge)
    return Result.ok()
  }

  private handleEdgeRemoved(
    doc: GraphDocument,
    event: EdgeRemovedEvent
  ): Result<void, DomainError> {
    doc._applyEdgeRemoved(event.edgeId)
    return Result.ok()
  }

  private handleEdgeLabelUpdated(
    doc: GraphDocument,
    event: EdgeLabelUpdatedEvent
  ): Result<void, DomainError> {
    doc._applyEdgeLabelUpdated(event.edgeId, event.label)
    return Result.ok()
  }

  private handleEdgeStyleUpdated(
    doc: GraphDocument,
    event: EdgeStyleUpdatedEvent
  ): Result<void, DomainError> {
    doc._applyEdgeStyleUpdated(event.edgeId, event.style)
    return Result.ok()
  }

  private handleTransaction(
    doc: GraphDocument,
    event: TransactionEvent
  ): Result<void, DomainError> {
    for (const subEvent of event.events) {
      const res = this.dispatch(doc, subEvent)
      if (res.isFailure()) return res
    }
    return Result.ok()
  }
}
