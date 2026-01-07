import { GraphDomainEvent } from '../../modules/diagram/domain/events/GraphDomainEvent'

export function getEventDescription(event: GraphDomainEvent): string {
  switch (event.type) {
    case 'NodeCreated':
      return `Created node "${event.label}" (${event.nodeType})`
    case 'NodeMoved':
      return `Moved ${event.nodeId} to (${event.position.x.toFixed(0)}, ${event.position.y.toFixed(0)})`
    case 'NodeLabelUpdated':
      return `Renamed ${event.nodeId} to "${event.label}"`
    case 'NodeDataUpdated':
      return `Updated data for ${event.nodeId}`
    case 'NodeParentUpdated':
      return event.parentId
        ? `Moved ${event.nodeId} to group ${event.parentId}`
        : `Ungrouped ${event.nodeId}`
    case 'NodeRemoved':
      return `Removed node ${event.nodeId}`
    case 'EdgeCreated':
      return `Connected ${event.sourceIds.source} -> ${event.sourceIds.target}`
    case 'EdgeRemoved':
      return `Removed edge ${event.edgeId}`
    case 'EdgeLabelUpdated':
      return `Renamed edge ${event.edgeId} to "${event.label}"`
    case 'EdgeStyleUpdated':
      return `Updated style for edge ${event.edgeId}`
    case 'TransactionCommitted':
      return `Transaction with ${event.events.length} events`
    default: {
      // Exhaustiveness check pattern - won't compile, but will
      // support old versions of the UI
      const _exhaustiveCheck: never = event
      // But return for UI safety if new events exist at runtime
      return JSON.stringify(_exhaustiveCheck)
    }
  }
}
