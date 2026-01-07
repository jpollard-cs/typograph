import { DEFAULT_DOC } from '../../../../core/defaultDoc'
import { TGraphDoc, TGraphNode, TGraphEdge, TGraphEvent } from '../../../../core/graphSchema'
import { GraphDomainEvent } from '../../domain/events/GraphDomainEvent'
import { Edge } from '../../domain/models/Edge'
import { GraphDocument } from '../../domain/models/GraphDocument'
import { Node } from '../../domain/models/Node'
import { EdgeId } from '../../domain/shared/EntityId'

import type { JsonObject } from '../../../../core/types/json'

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
      data: dto.data as JsonObject,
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
      type: node.type as any,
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
          data: n.data as JsonObject,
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

        return new Edge(edgeIdResult.getValue(), e.source, e.target, e.label, e.style, e.data)
      })
      .filter((e): e is Edge => e !== null)

    // Handle Events
    const events = dto.events
      .map((ev) => this.mapEventToDomain(ev))
      .filter((e): e is GraphDomainEvent => e !== null)

    const result = GraphDocument.restore({
      id: (dto.metadata as any)?.id || 'current',
      title: dto.title,
      nodes,
      edges,
      events,
      cursor: events.length,
      userId: (dto.metadata as any)?.userId,
      theme: dto.theme,
      configuration: dto.configuration,
    })

    // Fail safe: return new empty doc or throw?
    // Mapper should arguably throw or return Result, but signature is strict here.
    // Given existing code expects GraphDocument, we assume restore succeeds for valid DTOs.
    return result.getValue()
  }

  static toDTO(domain: GraphDocument): TGraphDoc {
    const nodes: TGraphNode[] = domain.nodes.map((n) => ({
      id: n.id.toString(),
      type: n.type as any,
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
    }))

    const events: TGraphEvent[] = domain.events.map((ev: GraphDomainEvent) =>
      this.mapEventToDTO(ev)
    )

    return {
      ...DEFAULT_DOC,
      title: domain.title,
      theme: domain.theme as any,
      configuration: domain.configuration as any,
      snapshot: {
        nodes,
        edges,
      },
      events,
      metadata: {
        id: domain.id.toString(),
        userId: domain.userId?.toString(),
      },
    }
  }

  private static mapEventToDomain(dto: TGraphEvent): GraphDomainEvent | null {
    switch (dto.op) {
      case 'add_node': {
        const nodeId = dto.payload.node?.id ?? dto.payload.id
        const nodeType = dto.payload.node?.type ?? dto.payload.type ?? ''
        const label = dto.payload.node?.label ?? dto.payload.label ?? ''
        const position = dto.payload.node?.position ?? dto.payload.position
        if (!nodeId || !position) return null // Required fields missing
        return {
          type: 'NodeCreated',
          id: dto.id,
          nodeId,
          nodeType,
          label,
          position,
          data: (dto.payload.node?.data ?? dto.payload.data) as JsonObject | undefined,
          timestamp: dto.ts,
        }
      }
      case 'move_node':
        return {
          type: 'NodeMoved',
          id: dto.id,
          nodeId: dto.payload.id,
          position: dto.payload.position,
          timestamp: dto.ts,
        }
      case 'remove_node':
        return {
          type: 'NodeRemoved',
          id: dto.id,
          nodeId: dto.payload.id,
          timestamp: dto.ts,
        }
      case 'add_edge': {
        const edgeId = dto.payload.edge?.id ?? dto.payload.id
        const source = dto.payload.edge?.source ?? dto.payload.source
        const target = dto.payload.edge?.target ?? dto.payload.target
        if (!edgeId || !source || !target) return null // Required fields missing
        return {
          type: 'EdgeCreated',
          id: dto.id,
          edgeId,
          sourceIds: { source, target },
          timestamp: dto.ts,
        }
      }
      case 'remove_edge':
        return {
          type: 'EdgeRemoved',
          id: dto.id, // Preserve event ID
          edgeId: dto.payload.id,
          timestamp: dto.ts,
        }
      case 'update_edge':
        return {
          type: 'EdgeStyleUpdated',
          id: dto.id,
          edgeId: dto.payload.id,
          style: dto.payload.style || {},
          timestamp: dto.ts,
        }
      case 'update_node':
        if (dto.payload.patch?.label) {
          return {
            type: 'NodeLabelUpdated',
            id: dto.id, // Preserve event ID
            nodeId: dto.payload.id,
            label: dto.payload.patch.label,
            timestamp: dto.ts,
          }
        }
        if (dto.payload.patch?.data) {
          return {
            type: 'NodeDataUpdated',
            id: dto.id, // Preserve event ID
            nodeId: dto.payload.id,
            data: dto.payload.patch.data as Partial<JsonObject>,
            timestamp: dto.ts,
          }
        }
        return null // Ignore generic updates for now or map to generic?
      case 'transaction':
        // Check if payload has events (new format)
        if (dto.payload.events) {
          return {
            type: 'TransactionCommitted',
            id: dto.id, // Preserve event ID
            events: dto.payload.events
              .map((e: TGraphEvent) => this.mapEventToDomain(e))
              .filter((e): e is GraphDomainEvent => e !== null),
            timestamp: dto.ts,
          }
        }
        return null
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
              data: domain.data ?? {},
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
      default:
        throw new Error(`Unknown event type: ${(domain as any).type}`)
    }
  }
}
