/**
 * Validates that node nesting depth doesn't exceed the configured maximum.
 * Uses constraints.maxNestingDepth configuration.
 */

import { getNode } from '../ValidationService'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphValidator, ValidationError, GraphConstraints } from '../ValidationService'

export class NestingDepthValidator implements GraphValidator {
  readonly name = 'nestingDepth'

  constructor(private readonly getConstraints: () => GraphConstraints) {}

  validate(state: GraphState): ValidationError[] {
    const constraints = this.getConstraints()
    const maxDepth = constraints.maxNestingDepth

    // If no max depth configured, skip validation
    if (maxDepth === undefined || maxDepth === Infinity) {
      return []
    }

    const errors: ValidationError[] = []

    // Calculate depth for each node
    const depthCache = new Map<string, number>()

    for (const [nodeId, node] of state.nodes) {
      const depth = this.calculateDepth(state, nodeId, depthCache)

      if (depth > maxDepth) {
        errors.push({
          code: 'MAX_NESTING_DEPTH_EXCEEDED',
          messageKey: 'validation.graph.maxNestingDepthExceeded',
          params: {
            nodeLabel: node.label,
            currentDepth: String(depth),
            maxDepth: String(maxDepth),
          },
          severity: 'error',
          nodeIds: [nodeId],
        })
      }
    }

    return errors
  }

  /**
   * Calculate the nesting depth of a node (how many parent levels above it)
   */
  private calculateDepth(
    state: GraphState,
    nodeId: string,
    cache: Map<string, number>,
    visited: Set<string> = new Set()
  ): number {
    // Check cache
    if (cache.has(nodeId)) {
      return cache.get(nodeId)!
    }

    // Prevent infinite loops from circular parent references
    if (visited.has(nodeId)) {
      return 0 // Circular reference, treat as root
    }
    visited.add(nodeId)

    const node = getNode(state, nodeId)
    if (!node || !node.parentId) {
      cache.set(nodeId, 0)
      return 0
    }

    // Parent exists, calculate its depth + 1
    const parentDepth = this.calculateDepth(state, node.parentId, cache, visited)
    const depth = parentDepth + 1

    cache.set(nodeId, depth)
    return depth
  }
}

/**
 * Check if adding a node as a child would exceed max nesting depth.
 * Use this for real-time validation before node creation/reparenting.
 */
export function wouldExceedNestingDepth(
  state: GraphState,
  parentId: string,
  maxDepth: number
): boolean {
  // Calculate parent's depth
  const depthCache = new Map<string, number>()
  const parentDepth = calculateNodeDepth(state, parentId, depthCache)

  // Child would be at parentDepth + 1
  return parentDepth + 1 > maxDepth
}

function calculateNodeDepth(
  state: GraphState,
  nodeId: string,
  cache: Map<string, number>,
  visited: Set<string> = new Set()
): number {
  if (cache.has(nodeId)) return cache.get(nodeId)!
  if (visited.has(nodeId)) return 0

  visited.add(nodeId)

  const node = getNode(state, nodeId)
  if (!node || !node.parentId) {
    cache.set(nodeId, 0)
    return 0
  }

  const depth = calculateNodeDepth(state, node.parentId, cache, visited) + 1
  cache.set(nodeId, depth)
  return depth
}
