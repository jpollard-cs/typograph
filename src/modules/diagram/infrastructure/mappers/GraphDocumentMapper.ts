import {
  TGraphDoc,
  TGraphNode,
  TGraphEdge,
  TGraphEvent,
  DEFAULT_DOC,
} from '../../../../core/graphSchema'
import { GraphDomainEvent } from '../../domain/events/GraphDomainEvent'
import { Edge } from '../../domain/models/Edge'
import { GraphDocument } from '../../domain/models/GraphDocument'
import { Node } from '../../domain/models/Node'
import { EdgeId } from '../../domain/shared/EntityId'

export class GraphDocumentMapper {
  /**
   * Convert a node DTO to domain Node
   */
  static nodeToDomain(dto: TGraphNode): Node | null {
    const result = Node.restore({
      id: dto.id,
      type: dto.type,
      label: dto.label,
      position: dto.position,
      data: dto.data,
      parentId: dto.parentId,
    })
    return result.isSuccess() ? result.getValue() : null
  }

  /**
   * Convert a domain Node to DTO
   */
  static nodeToDTO(node: Node): TGraphNode {
    return {
      id: node.id.toString(),
      type: node.type, // NodeType is string, no cast needed
      label: node.label,
      position: node.position.toDTO(),
      parentId: node.parentId,
      data: node.data.toDTO(),
    }
  }

  /**
   * Convert an edge DTO to domain Edge
   */
  static edgeToDomain(dto: TGraphEdge): Edge | null {
    const edgeIdResult = EdgeId.fromString(dto.id)
    if (edgeIdResult.isFailure()) return null
    return new Edge(
      edgeIdResult.getValue(),
      dto.source,
      dto.target,
      dto.label,
      dto.style,
      dto.data,
      dto.sourceHandle,
      dto.targetHandle
    )
  }

  /**
   * Convert a domain Edge to DTO
   */
  static edgeToDTO(edge: Edge): TGraphEdge {
    return {
      id: edge.id.toString(),
      source: edge.source,
      target: edge.target,
      label: edge.label,
      style: edge.style,
      data: edge.data,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
    }
  }

  // ===========================================================================
  // Full Document Mappers
  // ===========================================================================

  static toDomain(dto: TGraphDoc): GraphDocument {
    // Handle Nodes
    const nodes = dto.snapshot.nodes
      .map((n) => {
        const result = Node.restore({
          id: n.id,
          type: n.type,
          label: n.label,
          position: n.position,
          data: n.data,
          parentId: n.parentId,
        })
        return result.isSuccess() ? result.getValue() : null
      })
      .filter((n): n is Node => n !== null)

    // Handle Edges
    const edges = dto.snapshot.edges
      .map((e) => {
        const edgeIdResult = EdgeId.fromString(e.id)
        if (edgeIdResult.isFailure()) return null

        return new Edge(
          edgeIdResult.getValue(),
          e.source,
          e.target,
          e.label,
          e.style,
          e.data,
          e.sourceHandle,
          e.targetHandle
        )
      })
      .filter((e): e is Edge => e !== null)

    // Handle Events
    const events = dto.events
      .map((ev) => this.mapEventToDomain(ev))
      .filter((e): e is GraphDomainEvent => e !== null)

    // Extract metadata if present
    const metadata = dto.metadata as Record<string, unknown> | undefined
    const docId = typeof metadata?.id === 'string' ? metadata.id : 'current'
    const userId = typeof metadata?.userId === 'string' ? metadata.userId : undefined

    const result = GraphDocument.restore({
      id: docId,
      title: dto.title,
      nodes,
      edges,
      events,
      cursor: events.length,
      userId,
      theme: dto.theme,
      configuration: dto.configuration,
      typeDependencies: dto.typeDependencies,
      extensions: dto.extensions,
    })

    // Fail safe: return new empty doc or throw?
    // Mapper should arguably throw or return Result, but signature is strict here.
    // Given existing code expects GraphDocument, we assume restore succeeds for valid DTOs.
    return result.getValue()
  }

  static toDTO(domain: GraphDocument): TGraphDoc {
    const nodes: TGraphNode[] = domain.nodes.map((n) => ({
      id: n.id.toString(),
      type: n.type, // NodeType is string, no cast needed
      label: n.label,
      position: n.position.toDTO(),
      parentId: n.parentId,
      data: n.data.toDTO(),
    }))

    const edges: TGraphEdge[] = domain.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      label: e.label,
      style: e.style,
      data: e.data,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
    }))

    const events: TGraphEvent[] = domain.events.map((ev: GraphDomainEvent) =>
      this.mapEventToDTO(ev)
    )

    return {
      ...DEFAULT_DOC,
      title: domain.title,
      theme: domain.theme,
      configuration: domain.configuration as TGraphDoc['configuration'],
      typeDependencies: domain.typeDependencies,
      extensions: domain.extensions,
      snapshot: {
        nodes,
        edges,
      },
      events,
      metadata: {
        id: domain.id.toString(),
        // Omit undefined: canonical document metadata is JsonObject (no undefined values).
        ...(domain.userId ? { userId: domain.userId.toString() } : {}),
      },
    }
  }

  private static mapEventToDomain(dto: TGraphEvent): GraphDomainEvent | null {
    // Helper types for payload shapes since Zod schema is loose (Record<string, any>)
    interface NodePayload {
      node?: TGraphNode
      id?: string
      position?: { x: number; y: number }
      data?: Record<string, unknown>
      patch?: {
        label?: string
        data?: Record<string, unknown>
        parentId?: string
      }
    }

    interface EdgePayload {
      edge?: {
        id: string
        source: string
        target: string
      }
      id?: string
      style?: Record<string, unknown>
    }

    interface TransactionPayload {
      events?: TGraphEvent[]
    }

    switch (dto.op) {
      case 'add_node': {
        const p = dto.payload as NodePayload
        return {
          type: 'NodeCreated',
          id: dto.id, // Preserve event ID
          nodeId: p.node?.id || p.id || '',
          nodeType: p.node?.type || '',
          label: p.node?.label || '',
          position: p.node?.position || p.position || { x: 0, y: 0 },
          data: p.node?.data || p.data || {},
          timestamp: dto.ts,
        }
      }
      case 'move_node': {
        const p = dto.payload as NodePayload
        if (!p.id || !p.position) return null
        return {
          type: 'NodeMoved',
          id: dto.id, // Preserve event ID
          nodeId: p.id,
          position: p.position,
          timestamp: dto.ts,
        }
      }
      case 'remove_node': {
        const p = dto.payload as NodePayload
        if (!p.id) return null
        return {
          type: 'NodeRemoved',
          id: dto.id, // Preserve event ID
          nodeId: p.id,
          timestamp: dto.ts,
        }
      }
      case 'add_edge': {
        const p = dto.payload as EdgePayload
        const edgeId = p.edge?.id || p.id || ''
        if (!edgeId) return null
        return {
          type: 'EdgeCreated',
          id: dto.id, // Preserve event ID
          edgeId,
          sourceIds: { source: p.edge?.source || '', target: p.edge?.target || '' },
          timestamp: dto.ts,
        }
      }
      case 'remove_edge': {
        const p = dto.payload as EdgePayload
        if (!p.id) return null
        return {
          type: 'EdgeRemoved',
          id: dto.id, // Preserve event ID
          edgeId: p.id,
          timestamp: dto.ts,
        }
      }
      case 'update_edge': {
        const p = dto.payload as EdgePayload
        if (!p.id) return null
        return {
          type: 'EdgeStyleUpdated',
          id: dto.id,
          edgeId: p.id,
          style: (p.style as Record<string, unknown>) || {},
          timestamp: dto.ts,
        }
      }
      case 'update_node': {
        const p = dto.payload as NodePayload
        if (!p.id || !p.patch) return null

        if (p.patch.label) {
          return {
            type: 'NodeLabelUpdated',
            id: dto.id, // Preserve event ID
            nodeId: p.id,
            label: p.patch.label,
            timestamp: dto.ts,
          }
        }
        if (p.patch.data) {
          return {
            type: 'NodeDataUpdated',
            id: dto.id, // Preserve event ID
            nodeId: p.id,
            data: p.patch.data,
            timestamp: dto.ts,
          }
        }
        return null // Ignore generic updates for now or map to generic?
      }
      case 'transaction': {
        const p = dto.payload as TransactionPayload
        // Check if payload has events (new format)
        if (p.events) {
          return {
            type: 'TransactionCommitted',
            id: dto.id, // Preserve event ID
            events: p.events
              .map((e) => this.mapEventToDomain(e))
              .filter((e): e is GraphDomainEvent => e !== null),
            timestamp: dto.ts,
          }
        }
        return null
      }
      default:
        return null
    }
  }

  private static mapEventToDTO(domain: GraphDomainEvent): TGraphEvent {
    const base = {
      id: domain.id,
      ts: domain.timestamp,
      actor: 'user',
    }

    switch (domain.type) {
      case 'NodeCreated':
        return {
          ...base,
          op: 'add_node',
          payload: {
            node: {
              id: domain.nodeId,
              type: domain.nodeType,
              label: domain.label,
              position: domain.position,
              data: domain.data,
            },
          },
        }
      case 'NodeMoved':
        return {
          ...base,
          op: 'move_node',
          payload: {
            id: domain.nodeId,
            position: domain.position,
          },
        }
      case 'NodeRemoved':
        return {
          ...base,
          op: 'remove_node',
          payload: { id: domain.nodeId },
        }
      case 'NodeLabelUpdated':
        return {
          ...base,
          op: 'update_node',
          payload: {
            id: domain.nodeId,
            patch: { label: domain.label },
          },
        }
      case 'NodeDataUpdated':
        return {
          ...base,
          op: 'update_node',
          payload: {
            id: domain.nodeId,
            patch: { data: domain.data },
          },
        }
      case 'NodeParentUpdated':
        return {
          ...base,
          op: 'update_node',
          payload: {
            id: domain.nodeId,
            patch: { parentId: domain.parentId },
          },
        }
      case 'EdgeCreated':
        return {
          ...base,
          op: 'add_edge',
          payload: {
            edge: {
              id: domain.edgeId,
              source: domain.sourceIds.source,
              target: domain.sourceIds.target,
            },
          },
        }
      case 'EdgeRemoved':
        return {
          ...base,
          op: 'remove_edge',
          payload: { id: domain.edgeId },
        }
      case 'EdgeStyleUpdated':
        return {
          ...base,
          op: 'update_edge',
          payload: {
            id: domain.edgeId,
            style: domain.style,
          },
        }
      case 'TransactionCommitted':
        return {
          ...base,
          op: 'transaction',
          payload: {
            events: domain.events.map((e) => this.mapEventToDTO(e)),
          },
        }
      default: {
        // Type assertion to extract the type for error message
        const unknownEvent = domain as { type: string }
        throw new Error(`Unknown event type: ${unknownEvent.type}`)
      }
    }
  }
}
