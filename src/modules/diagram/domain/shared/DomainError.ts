export type DomainError =
  | ValidationError
  | NotFoundError
  | ConflictError
  | InvariantViolationError
  | AuthorizationError
  | PersistenceError

/**
 * Validation errors
 */
export type ValidationError =
  | { type: 'validation/empty-field'; field: string }
  | { type: 'validation/too-long'; field: string; maxLength: number; actualLength: number }
  | { type: 'validation/too-short'; field: string; minLength: number; actualLength: number }
  | { type: 'validation/invalid-format'; field: string; format: string; value: string }
  | { type: 'validation/out-of-range'; field: string; min: number; max: number; value: number }
  | { type: 'validation/invalid-color'; field: string; value: string }
  | { type: 'validation/custom'; message: string }

/**
 * Not found errors
 */
export type NotFoundError =
  | { type: 'not-found/node'; nodeId: string }
  | { type: 'not-found/edge'; edgeId: string }
  | { type: 'not-found/graph'; graphId: string }
  | { type: 'not-found/user'; userId: string }

/**
 * Conflict errors (state conflicts)
 */
export type ConflictError =
  | { type: 'conflict/node-already-exists'; nodeId: string }
  | { type: 'conflict/edge-already-exists'; edgeId: string }
  | { type: 'conflict/stale-base-version'; expected: number; actual: number }
  | { type: 'conflict/duplicate-label'; label: string }

/**
 * Invariant violations (business rules)
 */
export type InvariantViolationError =
  | { type: 'invariant/cannot-delete-connected-node'; nodeId: string; edgeCount: number }
  | { type: 'invariant/invalid-state-transition'; from: string; to: string }
  | { type: 'invariant/graph-must-have-title' }
  | { type: 'invariant/cannot-undo'; reason: string }
  | { type: 'invariant/empty-diagram' }
  | { type: 'invariant/internal-error'; message: string }
  | { type: 'invariant/unsupported-operation'; operation: string }

/**
 * Authorization errors
 */
export type AuthorizationError =
  | { type: 'authorization/user-not-owner'; userId: string; ownerId: string }
  | { type: 'authorization/permission-denied'; resource: string; action: string }

/**
 * Persistence/Infrastructure errors
 */
export type PersistenceError =
  | { type: 'persistence/save-failed'; reason: string }
  | { type: 'persistence/load-failed'; reason: string }
  | { type: 'persistence/corrupted-data'; details: string }
  | { type: 'persistence/deserialization-failed'; details: string }

// Error helpers
export const DomainErrors = {
  // Validation
  emptyField: (field: string): DomainError => ({
    type: 'validation/empty-field',
    field,
  }),

  tooLong: (field: string, maxLength: number, actualLength: number): DomainError => ({
    type: 'validation/too-long',
    field,
    maxLength,
    actualLength,
  }),

  outOfRange: (field: string, min: number, max: number, value: number): DomainError => ({
    type: 'validation/out-of-range',
    field,
    min,
    max,
    value,
  }),

  invalidColor: (field: string, value: string): DomainError => ({
    type: 'validation/invalid-color',
    field,
    value,
  }),

  invalidFormat: (field: string, format: string, value: string): DomainError => ({
    type: 'validation/invalid-format',
    field,
    format,
    value,
  }),

  // Not Found
  nodeNotFound: (nodeId: string): DomainError => ({
    type: 'not-found/node',
    nodeId,
  }),

  edgeNotFound: (edgeId: string): DomainError => ({
    type: 'not-found/edge',
    edgeId,
  }),

  graphNotFound: (graphId: string): DomainError => ({
    type: 'not-found/graph',
    graphId,
  }),

  // Conflicts
  nodeAlreadyExists: (nodeId: string): DomainError => ({
    type: 'conflict/node-already-exists',
    nodeId,
  }),

  edgeAlreadyExists: (edgeId: string): DomainError => ({
    type: 'conflict/edge-already-exists',
    edgeId,
  }),

  staleBaseVersion: (expected: number, actual: number): DomainError => ({
    type: 'conflict/stale-base-version',
    expected,
    actual,
  }),

  // Invariants
  cannotDeleteConnectedNode: (nodeId: string, edgeCount: number): DomainError => ({
    type: 'invariant/cannot-delete-connected-node',
    nodeId,
    edgeCount,
  }),

  emptyDiagram: (): DomainError => ({
    type: 'invariant/empty-diagram',
  }),

  // Persistence
  saveFailed: (reason: string): DomainError => ({
    type: 'persistence/save-failed',
    reason,
  }),

  loadFailed: (reason: string): DomainError => ({
    type: 'persistence/load-failed',
    reason,
  }),

  corruptedData: (details: string): DomainError => ({
    type: 'persistence/corrupted-data',
    details,
  }),

  deserializationFailed: (details: string): DomainError => ({
    type: 'persistence/deserialization-failed',
    details,
  }),

  // Generic/Migration helpers (to be deprecated)
  customValidation: (message: string): DomainError => ({
    type: 'validation/custom',
    message,
  }),

  internalError: (message: string): DomainError => ({
    type: 'invariant/internal-error',
    message,
  }),

  unsupportedOperation: (operation: string): DomainError => ({
    type: 'invariant/unsupported-operation',
    operation,
  }),
}
