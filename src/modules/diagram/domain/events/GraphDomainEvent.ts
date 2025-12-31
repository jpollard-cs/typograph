import { NodeId, EdgeId } from '../shared/EntityId';
import { Position } from '../models/Position';
import { NodeData } from '../models/NodeData';

// --- Granular Events ---

export interface NodeCreatedEvent {
    type: 'NodeCreated';
    nodeId: string; // Primitives for serialization
    nodeType: string;
    label: string;
    position: { x: number, y: number };
    data: any;
    timestamp: number;
}

export interface NodeMovedEvent {
    type: 'NodeMoved';
    nodeId: string;
    position: { x: number, y: number };
    timestamp: number;
}

export interface NodeLabelUpdatedEvent {
    type: 'NodeLabelUpdated';
    nodeId: string;
    label: string;
    timestamp: number;
}
// ... (existing)

export interface NodeDataUpdatedEvent {
    type: 'NodeDataUpdated';
    nodeId: string;
    data: any; // Partial<NodeDataDTO>
    timestamp: number;
}
export interface NodeRemovedEvent {
    type: 'NodeRemoved';
    nodeId: string;
    timestamp: number;
}

export interface EdgeCreatedEvent {
    type: 'EdgeCreated';
    edgeId: string;
    sourceIds: { source: string, target: string };
    timestamp: number;
}

export interface EdgeRemovedEvent {
    type: 'EdgeRemoved';
    edgeId: string;
    timestamp: number;
}

export interface TransactionEvent {
    type: 'TransactionCommitted';
    events: GraphDomainEvent[];
    timestamp: number;
}

export type GraphDomainEvent =
    | NodeCreatedEvent
    | NodeMovedEvent
    | NodeLabelUpdatedEvent
    | NodeDataUpdatedEvent
    | NodeRemovedEvent
    | EdgeCreatedEvent
    | EdgeRemovedEvent
    | TransactionEvent;

