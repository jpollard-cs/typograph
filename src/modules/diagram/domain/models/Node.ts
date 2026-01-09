import { GraphEvent } from './GraphEvent'
import { NodeData } from './NodeData'
import { Position } from './Position'
import { DomainError } from '../shared/DomainError'
import { DomainEventEmitter } from '../shared/DomainEventEmitter'
import { Entity } from '../shared/Entity'
import { NodeId } from '../shared/EntityId'
import { Result } from '../shared/Result'

import type { JsonObject } from '../../../../core/types/json'

// Define domain events locally for now, or import if centralized.
// Plan calls for Phase 2 to define strict events. For now, adapting to existing GraphEvent for compatibility.

export interface NodeDTO {
  id: string
  type: string
  label: string
  position: { x: number; y: number }
  data: JsonObject
  parentId?: string
  // Group node dimensions
  width?: number
  height?: number
}

/**
 * Node Entity.
 * Encapsulates state and business logic for a graph node.
 * Uses Composition for event emission.
 */
export class Node extends Entity<NodeId> {
  private readonly eventEmitter = new DomainEventEmitter()

  private constructor(
    id: NodeId,
    private _type: string,
    private _label: string,
    private _position: Position,
    private _data: NodeData,
    private _parentId?: string
  ) {
    super(id)
  }

  public static create(props: {
    id?: string
    type: string
    label: string
    position: Position
    data?: NodeData
    parentId?: string
  }): Result<Node> {
    if (props.label.trim().length === 0) {
      return Result.fail('Node label cannot be empty')
    }

    const nodeId = props.id ? NodeId.fromString(props.id).getValue() : NodeId.create()

    const node = new Node(
      nodeId,
      props.type,
      props.label,
      props.position,
      props.data || NodeData.empty(),
      props.parentId
    )

    // Record creation event
    // Note: Using existing GraphEvent structure "add_node" to maintain compatibility until Phase 2
    // Ideally: node.eventEmitter.add(new NodeCreatedEvent(...));
    return Result.ok(node)
  }

  // Reconstitute from storage/DTO (no validation, no events)
  public static restore(props: {
    id: string
    type: string
    label: string
    position: { x: number; y: number }
    data?: unknown
    parentId?: string
  }): Result<Node, DomainError> {
    const idResult = NodeId.fromString(props.id)
    if (idResult.isFailure()) return Result.fail(idResult.getError())

    const posResult = Position.create(props.position.x, props.position.y)
    if (posResult.isFailure()) {
      const error = posResult.getError() // Returns DomainError
      return Result.fail(error)
    }

    const data = NodeData.fromRaw(props.data)

    return Result.ok(
      new Node(
        idResult.getValue(),
        props.type,
        props.label,
        posResult.getValue(),
        data,
        props.parentId
      )
    )
  }

  // --- Commands ---

  public updateLabel(newLabel: string): Result<void> {
    if (newLabel.trim().length === 0) return Result.fail('Label cannot be empty')
    if (newLabel === this._label) return Result.ok() // No-op

    this._label = newLabel
    // this.eventEmitter.add(...) // Phase 2
    return Result.ok()
  }

  public moveTo(newPosition: Position): Result<void> {
    this._position = newPosition
    // this.eventEmitter.add(...) // Phase 2
    return Result.ok()
  }

  public updateData(newData: NodeData): Result<void> {
    this._data = newData
    return Result.ok()
  }

  public updateParentId(parentId: string | undefined): void {
    this._parentId = parentId
  }

  // --- Queries ---

  get type(): string {
    return this._type
  }
  get label(): string {
    return this._label
  }
  get position(): Position {
    return this._position
  }
  get data(): NodeData {
    return this._data
  }

  get parentId(): string | undefined {
    return this._parentId
  }

  public setParent(parentId: string | undefined): void {
    this._parentId = parentId
  }

  get domainEvents(): ReadonlyArray<GraphEvent> {
    return this.eventEmitter.events
  }

  public pullDomainEvents(): GraphEvent[] {
    return this.eventEmitter.pull()
  }

  // Compat helper for DTO/Mappers
  public toDTO(): NodeDTO {
    const dataDTO = this.data.toDTO()
    // Extract dimensions from dataDTO with proper type check
    const dataDTOObj = dataDTO as Record<string, unknown>
    return {
      id: this.id.toString(),
      type: this.type,
      label: this.label,
      position: this.position.toDTO(),
      data: dataDTO,
      parentId: this._parentId,
      // Include dimensions from data for layout calculations
      width: typeof dataDTOObj.width === 'number' ? dataDTOObj.width : undefined,
      height: typeof dataDTOObj.height === 'number' ? dataDTOObj.height : undefined,
    }
  }

  public clone(): Node {
    // Deep copy via restore/DTO pattern
    return Node.restore(this.toDTO()).getValue()
  }
}
