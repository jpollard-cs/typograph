// --- Granular Events ---

import type { JsonObject } from '../../../../core/types/json'

export interface NodeCreatedEvent {
  type: 'NodeCreated'
  id: string // Event ID for persistence stability
  nodeId: string // Primitives for serialization
  nodeType: string
  label: string
  position: { x: number; y: number }
  data: JsonObject | undefined
  timestamp: number
}

export interface NodeMovedEvent {
  type: 'NodeMoved'
  id: string // Event ID for persistence stability
  nodeId: string
  position: { x: number; y: number }
  timestamp: number
}

export interface NodeLabelUpdatedEvent {
  type: 'NodeLabelUpdated'
  id: string // Event ID for persistence stability
  nodeId: string
  label: string
  timestamp: number
}
// ... (existing)

export interface NodeDataUpdatedEvent {
  type: 'NodeDataUpdated'
  id: string // Event ID for persistence stability
  nodeId: string
  data: Partial<JsonObject> // Partial node data update
  timestamp: number
}
export interface NodeParentUpdatedEvent {
  type: 'NodeParentUpdated'
  id: string // Event ID for persistence stability
  nodeId: string
  parentId: string | undefined
  timestamp: number
}

export interface NodeRemovedEvent {
  type: 'NodeRemoved'
  id: string // Event ID for persistence stability
  nodeId: string
  timestamp: number
}

export interface EdgeCreatedEvent {
  type: 'EdgeCreated'
  id: string // Event ID for persistence stability
  edgeId: string
  sourceIds: { source: string; target: string }
  timestamp: number
}

export interface EdgeRemovedEvent {
  type: 'EdgeRemoved'
  id: string // Event ID for persistence stability
  edgeId: string
  timestamp: number
}

export interface EdgeLabelUpdatedEvent {
  type: 'EdgeLabelUpdated'
  id: string // Event ID for persistence stability
  edgeId: string
  label: string
  timestamp: number
}

export interface EdgeStyleUpdatedEvent {
  type: 'EdgeStyleUpdated'
  id: string // Event ID for persistence stability
  edgeId: string
  style: {
    dashed?: boolean
    animated?: boolean
    color?: string
    width?: number
    type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
  }
  timestamp: number
}

export interface TransactionEvent {
  type: 'TransactionCommitted'
  id: string // Event ID for persistence stability
  events: GraphDomainEvent[]
  timestamp: number
}

export type GraphDomainEvent =
  | NodeCreatedEvent
  | NodeMovedEvent
  | NodeLabelUpdatedEvent
  | NodeDataUpdatedEvent
  | NodeParentUpdatedEvent
  | NodeRemovedEvent
  | EdgeCreatedEvent
  | EdgeRemovedEvent
  | EdgeLabelUpdatedEvent
  | EdgeStyleUpdatedEvent
  | TransactionEvent
