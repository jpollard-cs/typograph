import {
  EdgeCreatedEvent,
  EdgeLabelUpdatedEvent,
  EdgeRemovedEvent,
  EdgeStyleUpdatedEvent,
  GraphDomainEvent,
  NodeCreatedEvent,
  NodeDataUpdatedEvent,
  NodeLabelUpdatedEvent,
  NodeMovedEvent,
  NodeParentUpdatedEvent,
  NodeRemovedEvent,
  TransactionEvent,
} from './GraphDomainEvent'
import { Edge } from '../models/Edge'
import { Node } from '../models/Node'
import { Position } from '../models/Position'
import { generateId } from '../shared/IdGenerator'

import type { JsonObject } from '../../../../core/types/json'

export class EventFactory {
  static nodeCreated(node: Node): NodeCreatedEvent {
    return {
      type: 'NodeCreated',
      id: generateId('evt_'),
      nodeId: node.id.toString(),
      nodeType: node.type,
      label: node.label,
      position: node.position.toDTO(),
      data: node.data.toDTO(),
      timestamp: Date.now(),
    }
  }

  static nodeMoved(nodeId: string, position: Position): NodeMovedEvent {
    return {
      type: 'NodeMoved',
      id: generateId('evt_'),
      nodeId,
      position: position.toDTO(),
      timestamp: Date.now(),
    }
  }

  static nodeLabelUpdated(nodeId: string, label: string): NodeLabelUpdatedEvent {
    return {
      type: 'NodeLabelUpdated',
      id: generateId('evt_'),
      nodeId,
      label,
      timestamp: Date.now(),
    }
  }

  static nodeDataUpdated<T extends Partial<JsonObject>>(
    nodeId: string,
    data: T
  ): NodeDataUpdatedEvent {
    return {
      type: 'NodeDataUpdated',
      id: generateId('evt_'),
      nodeId,
      data,
      timestamp: Date.now(),
    }
  }

  static nodeParentUpdated(nodeId: string, parentId: string | null): NodeParentUpdatedEvent {
    return {
      type: 'NodeParentUpdated',
      id: generateId('evt_'),
      nodeId,
      parentId: parentId ?? undefined,
      timestamp: Date.now(),
    }
  }

  static nodeRemoved(nodeId: string): NodeRemovedEvent {
    return {
      type: 'NodeRemoved',
      id: generateId('evt_'),
      nodeId,
      timestamp: Date.now(),
    }
  }

  static edgeCreated(edge: Edge): EdgeCreatedEvent {
    return {
      type: 'EdgeCreated',
      id: generateId('evt_'),
      edgeId: edge.id.toString(),
      sourceIds: {
        source: edge.source,
        target: edge.target,
      },
      timestamp: Date.now(),
    }
  }

  static edgeLabelUpdated(edgeId: string, label: string): EdgeLabelUpdatedEvent {
    return {
      type: 'EdgeLabelUpdated',
      id: generateId('evt_'),
      edgeId,
      label,
      timestamp: Date.now(),
    }
  }

  static edgeStyleUpdated(
    edgeId: string,
    style: {
      dashed?: boolean
      animated?: boolean
      color?: string
      width?: number
    }
  ): EdgeStyleUpdatedEvent {
    return {
      type: 'EdgeStyleUpdated',
      id: generateId('evt_'),
      edgeId,
      style,
      timestamp: Date.now(),
    }
  }

  static edgeRemoved(edgeId: string): EdgeRemovedEvent {
    return {
      type: 'EdgeRemoved',
      id: generateId('evt_'),
      edgeId,
      timestamp: Date.now(),
    }
  }

  static transaction(events: GraphDomainEvent[]): TransactionEvent {
    return {
      type: 'TransactionCommitted',
      id: generateId('evt_'),
      events,
      timestamp: Date.now(),
    }
  }
}
