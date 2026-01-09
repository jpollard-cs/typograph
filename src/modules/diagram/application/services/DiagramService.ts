import { Edge } from '../../domain/models/Edge'
import { GraphDocument } from '../../domain/models/GraphDocument'
import { Node } from '../../domain/models/Node'
import { NodeData } from '../../domain/models/NodeData'
import { Position } from '../../domain/models/Position'
import { NodeId, EdgeId } from '../../domain/shared/EntityId'
import { GraphDocumentMapper } from '../../infrastructure/mappers/GraphDocumentMapper'

import type { TGraphDoc, TGraphNode, TGraphEdge, TTheme } from '../../../../core/graphSchema'
import type { GraphConfiguration } from '../../domain/models/GraphDocument'

type Subscriber = () => void

/**
 * Application Service for diagram operations
 *
 * This service acts as a facade between the UI and domain layers.
 * It:
 * - Accepts and returns DTOs (TGraphDoc, TGraphNode, etc.)
 * - Internally manages domain objects (GraphDocument)
 * - Handles all DTO ↔ Domain conversions
 * - Notifies subscribers when document changes
 *
 * UI components should NEVER:
 * - Import GraphDocument directly
 * - Import GraphDocumentMapper
 * - Know about domain objects
 */
export class DiagramService {
  private document: GraphDocument
  private subscribers: Set<Subscriber> = new Set()
  private version = 0

  constructor(document: GraphDocument) {
    this.document = document
  }

  /**
   * Subscribe to document changes
   * Returns an unsubscribe function
   */
  subscribe(callback: Subscriber): () => void {
    this.subscribers.add(callback)
    return () => {
      this.subscribers.delete(callback)
    }
  }

  /**
   * Get current version number (increments on every change)
   */
  getVersion(): number {
    return this.version
  }

  /**
   * Notify all subscribers of a change
   */
  private notify(): void {
    this.version++
    this.subscribers.forEach((callback) => callback())
  }

  /**
   * Get the current document as a DTO
   */
  getDocument(): TGraphDoc {
    return GraphDocumentMapper.toDTO(this.document)
  }

  /**
   * Get the raw domain object (for domain-specific operations like cycle detection)
   * This should be used sparingly - prefer adding methods to this service instead
   */
  getDomainDocument(): GraphDocument {
    return this.document
  }

  /**
   * Replace the entire document
   */
  setDocument(doc: GraphDocument): void {
    this.document = doc
    this.notify()
  }

  /**
   * Get document title
   */
  getTitle(): string {
    return this.document.title
  }

  /**
   * Update document title
   */
  updateTitle(title: string): void {
    this.document.title = title
    this.notify()
  }

  /**
   * Get theme
   */
  getTheme(): TTheme {
    return this.document.theme
  }

  /**
   * Update theme
   */
  updateTheme(theme: TTheme): void {
    this.document.theme = theme
    this.notify()
  }

  /**
   * Get nodes as DTOs
   */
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

  /**
   * Get edges as DTOs
   */
  getEdges(): TGraphEdge[] {
    return this.document.edges.map((edge) => ({
      id: edge.id.toString(),
      source: edge.source,
      target: edge.target,
      label: edge.label,
      style: edge.style,
    }))
  }

  /**
   * Add a new node
   */
  addNode(nodeProps: {
    id?: string
    position: { x: number; y: number }
    data: unknown
    type?: string
    label?: string
  }): void {
    const posRes = Position.create(nodeProps.position.x, nodeProps.position.y)
    const nodeRes = Node.create({
      id: nodeProps.id, // Pass through the id if provided
      type: nodeProps.type || 'box',
      label: nodeProps.label || '',
      position: posRes.isSuccess() ? posRes.getValue() : Position.create(0, 0).getValue(),
      data: NodeData.fromRaw(nodeProps.data),
    })

    if (nodeRes.isSuccess()) {
      this.document.addNode(nodeRes.getValue())
      this.notify()
    }
  }

  /**
   * Remove a node
   */
  removeNode(nodeId: string): void {
    const nodeIdRes = NodeId.fromString(nodeId)
    if (nodeIdRes.isSuccess()) {
      this.document.removeNode(nodeIdRes.getValue())
      this.notify()
    }
  }

  /**
   * Remove multiple nodes
   */
  removeNodes(nodeIds: string[]): void {
    this.document.removeNodes(nodeIds)
    this.notify()
  }

  /**
   * Move a node
   */
  moveNode(nodeId: string, x: number, y: number): void {
    const nodeIdRes = NodeId.fromString(nodeId)
    if (nodeIdRes.isSuccess()) {
      this.document.moveNode(nodeIdRes.getValue(), { x, y })
      this.notify()
    }
  }

  /**
   * Add an edge
   */
  addEdge(source: string, target: string): void {
    const edgeId = EdgeId.create()
    const sourceRes = NodeId.fromString(source)
    const targetRes = NodeId.fromString(target)

    if (sourceRes.isSuccess() && targetRes.isSuccess()) {
      const edge = new Edge(edgeId, source, target)
      this.document.addEdge(edge)
      this.notify()
    }
  }

  /**
   * Remove an edge
   */
  removeEdge(edgeId: string): void {
    const result = this.document.removeEdge({ toString: () => edgeId })
    if (result.isSuccess()) {
      this.notify()
    }
  }

  /**
   * Update a node
   */
  updateNode(nodeId: string, patch: Partial<TGraphNode>): void {
    const result = this.document.updateNode(nodeId, patch)
    if (result.isFailure()) {
      console.error('DiagramService.updateNode failed:', nodeId, patch, result.getError())
    }
    this.notify()
  }

  /**
   * Update an edge
   */
  updateEdge(edgeId: string, patch: Partial<TGraphEdge>): void {
    this.document.updateEdge(edgeId, patch)
    this.notify()
  }

  /**
   * Update configuration
   */
  updateConfiguration(config: Partial<GraphConfiguration>): void {
    this.document.updateConfiguration(config)
    this.notify()
  }

  /**
   * Apply layout positions
   */
  applyLayout(positions: { nodeId: string; x: number; y: number }[]): void {
    this.document.applyLayout(positions)
    this.notify()
  }

  /**
   * Undo last operation
   */
  undo(): boolean {
    const result = this.document.undo()
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  /**
   * Redo last undone operation
   */
  redo(): boolean {
    const result = this.document.redo()
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  /**
   * Jump to specific history index
   */
  jumpTo(index: number): boolean {
    const result = this.document.jumpTo(index)
    if (result.isSuccess()) {
      this.notify()
      return true
    }
    return false
  }

  /**
   * Get history information
   */
  getHistory() {
    return {
      events: this.document.events,
      currentIndex: this.document.events.length,
      canUndo: this.document.canUndo(),
      canRedo: this.document.canRedo(),
    }
  }

  /**
   * Check if document is a DAG (acyclic)
   */
  isAcyclic(): boolean {
    return this.document.isAcyclic
  }

  /**
   * Get detected cycles
   */
  getCycles(): string[][] {
    return this.document.cycles
  }

  /**
   * Get strongly connected components
   */
  getStronglyConnectedComponents(): string[][] {
    return this.document.stronglyConnectedComponents
  }

  /**
   * Get graph constraints
   */
  getConstraints() {
    return this.document.constraints
  }

  /**
   * Check if an edge would create a cycle
   */
  wouldCreateCycle(sourceId: string, targetId: string): boolean {
    return this.document.wouldCreateCycle(sourceId, targetId)
  }
}
