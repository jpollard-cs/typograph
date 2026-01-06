/**
 * Validates that edges only connect allowed node types.
 * Uses constraints.allowedConnections configuration.
 */

import { getNode } from '../ValidationService'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphValidator, ValidationError, GraphConstraints } from '../ValidationService'

export class ConnectionTypeValidator implements GraphValidator {
  readonly name = 'connectionType'

  constructor(private readonly getConstraints: () => GraphConstraints) {}

  validate(state: GraphState): ValidationError[] {
    const constraints = this.getConstraints()
    const allowedConnections = constraints.allowedConnections

    // If no connection restrictions defined, everything is allowed
    if (!allowedConnections || allowedConnections.length === 0) {
      return []
    }

    const errors: ValidationError[] = []

    // Build lookup set for fast checking
    const allowedSet = new Set(allowedConnections.map((c) => `${c.sourceType}:${c.targetType}`))

    // Check each edge
    for (const [edgeId, edge] of state.edges) {
      const sourceNode = getNode(state, edge.source)
      const targetNode = getNode(state, edge.target)

      if (!sourceNode || !targetNode) {
        // Dangling edge - different validation concern
        continue
      }

      const connectionKey = `${sourceNode.type}:${targetNode.type}`

      if (!allowedSet.has(connectionKey)) {
        errors.push({
          code: 'INVALID_CONNECTION_TYPE',
          messageKey: 'validation.graph.invalidConnectionType',
          params: {
            sourceType: sourceNode.type,
            targetType: targetNode.type,
            sourceLabel: sourceNode.label,
            targetLabel: targetNode.label,
          },
          severity: 'error',
          nodeIds: [edge.source, edge.target],
          edgeIds: [edgeId],
        })
      }
    }

    return errors
  }
}

/**
 * Check if a specific connection would be allowed.
 * Use this for real-time validation before edge creation.
 */
export function isConnectionAllowed(
  constraints: GraphConstraints,
  sourceType: string,
  targetType: string
): boolean {
  const allowedConnections = constraints.allowedConnections

  // No restrictions = everything allowed
  if (!allowedConnections || allowedConnections.length === 0) {
    return true
  }

  return allowedConnections.some((c) => c.sourceType === sourceType && c.targetType === targetType)
}
