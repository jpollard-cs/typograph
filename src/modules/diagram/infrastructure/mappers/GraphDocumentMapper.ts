

import { GraphDocument } from '../../domain/models/GraphDocument';
import { Node } from '../../domain/models/Node';
import { Edge } from '../../domain/models/Edge';
import { GraphDomainEvent, TransactionEvent } from '../../domain/events/GraphDomainEvent';
import { EntityId, EdgeId } from '../../domain/shared/EntityId';
import { TGraphDoc, TGraphNode, TGraphEdge, TGraphEvent, DEFAULT_DOC } from '../../../../core/graphSchema';
import { generateId } from '../../domain/shared/IdGenerator';

export class GraphDocumentMapper {
    static toDomain(dto: TGraphDoc): GraphDocument {
        // Handle Nodes
        const nodes = (dto.snapshot.nodes || []).map(n => {
            const result = Node.restore({
                id: n.id,
                type: n.type,
                label: n.label,
                position: n.position,
                data: n.data
            });
            return result.isSuccess() ? result.getValue() : null;
        }).filter((n): n is Node => n !== null);

        // Handle Edges
        const edges = (dto.snapshot.edges || []).map(e => {
            const edgeIdResult = EdgeId.fromString(e.id);
            if (edgeIdResult.isFailure()) return null;

            return new Edge(
                edgeIdResult.getValue(),
                e.source,
                e.target,
                e.label,
                e.style,
                e.data
            );
        }).filter((e): e is Edge => e !== null);

        // Handle Events
        const events = (dto.events || []).map(ev => this.mapEventToDomain(ev)).filter((e): e is GraphDomainEvent => e !== null);

        const result = GraphDocument.restore({
            id: (dto.metadata as any)?.id || 'current',
            title: dto.title,
            nodes,
            edges,
            events,
            cursor: events.length,
            userId: (dto.metadata as any)?.userId,
            theme: dto.theme,
            configuration: dto.configuration
        });

        // Fail safe: return new empty doc or throw? 
        // Mapper should arguably throw or return Result, but signature is strict here.
        // Given existing code expects GraphDocument, we assume restore succeeds for valid DTOs.
        return result.getValue();
    }

    static toDTO(domain: GraphDocument): TGraphDoc {
        const nodes: TGraphNode[] = domain.nodes.map(n => ({
            id: n.id.toString(),
            type: n.type as any,
            label: n.label,
            position: n.position.toDTO(),
            data: n.data.toDTO()
        }));

        const edges: TGraphEdge[] = domain.edges.map(e => ({
            id: e.id.toString(),
            source: e.source,
            target: e.target,
            label: e.label,
            style: e.style,
            data: e.data
        }));

        const events: TGraphEvent[] = domain.events.map((ev: GraphDomainEvent) => this.mapEventToDTO(ev));

        return {
            ...DEFAULT_DOC,
            title: domain.title,
            theme: domain.theme as any,
            configuration: domain.configuration as any,
            snapshot: {
                nodes,
                edges
            },
            events,
            metadata: {
                id: domain.id.toString(),
                userId: domain.userId?.toString()
            }
        };
    }

    private static mapEventToDomain(dto: TGraphEvent): GraphDomainEvent | null {
        switch (dto.op) {
            case 'add_node':
                return {
                    type: 'NodeCreated',
                    id: dto.id, // Preserve event ID
                    nodeId: dto.payload.node?.id || dto.payload.id, // Support varied payload shapes
                    nodeType: dto.payload.node?.type,
                    label: dto.payload.node?.label,
                    position: dto.payload.node?.position || dto.payload.position,
                    data: dto.payload.node?.data || dto.payload.data,
                    timestamp: dto.ts
                };
            case 'move_node':
                return {
                    type: 'NodeMoved',
                    id: dto.id, // Preserve event ID
                    nodeId: dto.payload.id,
                    position: dto.payload.position,
                    timestamp: dto.ts
                };
            case 'remove_node':
                return {
                    type: 'NodeRemoved',
                    id: dto.id, // Preserve event ID
                    nodeId: dto.payload.id,
                    timestamp: dto.ts
                };
            case 'add_edge':
                return {
                    type: 'EdgeCreated',
                    id: dto.id, // Preserve event ID
                    edgeId: dto.payload.edge?.id || dto.payload.id,
                    sourceIds: { source: dto.payload.edge?.source, target: dto.payload.edge?.target },
                    timestamp: dto.ts
                };
            case 'remove_edge':
                return {
                    type: 'EdgeRemoved',
                    id: dto.id, // Preserve event ID
                    edgeId: dto.payload.id,
                    timestamp: dto.ts
                };
            case 'update_node':
                if (dto.payload.patch?.label) {
                    return {
                        type: 'NodeLabelUpdated',
                        id: dto.id, // Preserve event ID
                        nodeId: dto.payload.id,
                        label: dto.payload.patch.label,
                        timestamp: dto.ts
                    };
                }
                return null; // Ignore generic updates for now or map to generic?
            case 'transaction':
                // Check if payload has events (new format)
                if (dto.payload.events) {
                    return {
                        type: 'TransactionCommitted',
                        id: dto.id, // Preserve event ID
                        events: (dto.payload.events as TGraphEvent[]).map((e: TGraphEvent) => this.mapEventToDomain(e)).filter((e): e is GraphDomainEvent => e !== null),
                        timestamp: dto.ts
                    };
                }
                return null;
            default:
                return null;
        }
    }

    private static mapEventToDTO(domain: GraphDomainEvent): TGraphEvent {
        const base = {
            id: (domain as any).id || generateId('evt_'), // Use stored ID or generate new one
            ts: (domain as any).timestamp || Date.now(),
            actor: 'user'
        };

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
                            data: domain.data
                        }
                    }
                };
            case 'NodeMoved':
                return {
                    ...base,
                    op: 'move_node',
                    payload: {
                        id: domain.nodeId,
                        position: domain.position
                    }
                };
            case 'NodeRemoved':
                return {
                    ...base,
                    op: 'remove_node',
                    payload: { id: domain.nodeId }
                };
            case 'NodeLabelUpdated':
                return {
                    ...base,
                    op: 'update_node',
                    payload: {
                        id: domain.nodeId,
                        patch: { label: domain.label }
                    }
                };
            case 'EdgeCreated':
                return {
                    ...base,
                    op: 'add_edge',
                    payload: {
                        edge: {
                            id: domain.edgeId,
                            source: domain.sourceIds.source,
                            target: domain.sourceIds.target
                        }
                    }
                };
            case 'EdgeRemoved':
                return {
                    ...base,
                    op: 'remove_edge',
                    payload: { id: domain.edgeId }
                };
            case 'TransactionCommitted':
                return {
                    ...base,
                    op: 'transaction',
                    payload: {
                        events: domain.events.map(e => this.mapEventToDTO(e))
                    }
                };
            default:
                throw new Error(`Unknown event type: ${(domain as any).type}`);
        }
    }
}
