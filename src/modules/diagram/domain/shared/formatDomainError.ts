import type { DomainError } from './DomainError'

/**
 * Format a DomainError into a user-friendly string
 */
export function formatDomainError(error: DomainError): string {
  switch (error.type) {
    // Validation errors
    case 'validation/empty-field':
      return `${error.field} is required`
    case 'validation/too-long':
      return `${error.field} is too long (max: ${error.maxLength})`
    case 'validation/too-short':
      return `${error.field} is too short (min: ${error.minLength})`
    case 'validation/invalid-format':
      return `${error.field} has invalid format`
    case 'validation/out-of-range':
      return `${error.field} is out of range (${error.min}-${error.max})`
    case 'validation/invalid-color':
      return `Invalid color: ${error.value}`
    case 'validation/custom':
      return error.message

    // Not found errors
    case 'not-found/node':
      return `Node not found: ${error.nodeId}`
    case 'not-found/edge':
      return `Edge not found: ${error.edgeId}`
    case 'not-found/graph':
      return `Graph not found: ${error.graphId}`
    case 'not-found/user':
      return `User not found: ${error.userId}`

    // Conflict errors
    case 'conflict/node-already-exists':
      return `Node already exists: ${error.nodeId}`
    case 'conflict/edge-already-exists':
      return `Edge already exists: ${error.edgeId}`
    case 'conflict/stale-base-version':
      return `Command is stale (expected version ${error.expected}, current version ${error.actual})`
    case 'conflict/duplicate-label':
      return `Duplicate label: ${error.label}`

    // Invariant errors
    case 'invariant/cannot-delete-connected-node':
      return `Cannot delete node with ${error.edgeCount} connections`
    case 'invariant/invalid-state-transition':
      return `Invalid state transition from ${error.from} to ${error.to}`
    case 'invariant/graph-must-have-title':
      return 'Graph must have a title'
    case 'invariant/cannot-undo':
      return `Cannot undo: ${error.reason}`
    case 'invariant/empty-diagram':
      return 'Cannot save an empty diagram'
    case 'invariant/internal-error':
      return error.message
    case 'invariant/unsupported-operation':
      return `Unsupported operation: ${error.operation}`

    // Persistence errors
    case 'persistence/save-failed':
      return `Failed to save: ${error.reason}`
    case 'persistence/load-failed':
      return `Failed to load: ${error.reason}`
    case 'persistence/corrupted-data':
      return `Data is corrupted: ${error.details}`
    case 'persistence/deserialization-failed':
      return `Invalid data format: ${error.details}`

    // Authorization errors
    case 'authorization/user-not-owner':
      return 'You do not have permission to perform this action'
    case 'authorization/permission-denied':
      return `Permission denied for ${error.action} on ${error.resource}`

    default:
      return 'An unexpected error occurred'
  }
}
