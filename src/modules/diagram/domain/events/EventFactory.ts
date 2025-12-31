import {
    GraphDomainEvent,
    NodeCreatedEvent,
    NodeMovedEvent,
    NodeLabelUpdatedEvent,
    NodeDataUpdatedEvent,
    NodeRemovedEvent,
    EdgeCreatedEvent,
    EdgeRemovedEvent,
    TransactionEvent
} from './GraphDomainEvent';
import { Node } from '../models/Node';
import { Edge } from '../models/Edge';
import { Position } from '../models/Position';

export class EventFactory {
    static nodeCreated(node: Node): NodeCreatedEvent {
        return {
            type: 'NodeCreated',
            nodeId: node.id.toString(),
            nodeType: node.type,
            label: node.label,
            position: node.position.toDTO(),
            data: node.data.toDTO(),
            timestamp: Date.now()
        };
    }

    static nodeMoved(nodeId: string, position: Position): NodeMovedEvent {
        return {
            type: 'NodeMoved',
            nodeId,
            position: position.toDTO(),
            timestamp: Date.now()
        };
    }

    static nodeLabelUpdated(nodeId: string, label: string): NodeLabelUpdatedEvent {
        return {
            type: 'NodeLabelUpdated',
            nodeId,
            label,
            timestamp: Date.now()
        };
    }

    static nodeDataUpdated(nodeId: string, data: any): NodeDataUpdatedEvent {
        return {
            type: 'NodeDataUpdated',
            nodeId,
            data,
            timestamp: Date.now()
        };
    }

    static nodeRemoved(nodeId: string): NodeRemovedEvent {
        return {
            type: 'NodeRemoved',
            nodeId,
            timestamp: Date.now()
        };
    }

    static edgeCreated(edge: Edge): EdgeCreatedEvent {
        return {
            type: 'EdgeCreated',
            edgeId: edge.id.toString(),
            sourceIds: { source: edge.source, target: edge.target },
            timestamp: Date.now()
        };
    }

    static edgeRemoved(edgeId: string): EdgeRemovedEvent {
        return {
            type: 'EdgeRemoved',
            edgeId,
            timestamp: Date.now()
        };
    }

    static transaction(events: GraphDomainEvent[]): TransactionEvent {
        return {
            type: 'TransactionCommitted',
            events,
            timestamp: Date.now()
        };
    }
}
