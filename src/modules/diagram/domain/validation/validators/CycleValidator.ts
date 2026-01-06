/**
 * Validates that graph has no cycles (enforces DAG structure).
 * Only active when constraints.allowCycles === false
 */

import { buildAdjacencyList, getNode } from '../ValidationService'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphValidator, ValidationError, GraphConstraints } from '../ValidationService'

export class CycleValidator implements GraphValidator {
  readonly name = 'cycle'

  constructor(private readonly getConstraints: () => GraphConstraints) {}

  validate(state: GraphState): ValidationError[] {
    const constraints = this.getConstraints()

    // If cycles are allowed, no validation needed
    if (constraints.allowCycles !== false) {
      return []
    }

    const cycles = this.detectCycles(state)

    if (cycles.length === 0) {
      return []
    }

    // Return one error per cycle (limit to first 5 for performance)
    return cycles.slice(0, 5).map((cycle) => {
      const nodeLabels = cycle
        .map((id) => getNode(state, id)?.label || id)
        .slice(0, 3)
        .join(' → ')

      return {
        code: 'CYCLE_DETECTED',
        messageKey: 'validation.graph.cycleDetected',
        params: {
          path: nodeLabels + (cycle.length > 3 ? ' → ...' : ''),
          count: String(cycle.length),
        },
        severity: 'error',
        nodeIds: cycle,
      }
    })
  }

  /**
   * Detect cycles using DFS (limited to first 10 cycles for performance)
   */
  private detectCycles(state: GraphState, maxCycles: number = 10): string[][] {
    const cycles: string[][] = []
    const visited = new Set<string>()
    const recursionStack = new Set<string>()
    const path: string[] = []

    const adjacency = buildAdjacencyList(state)

    const dfs = (nodeId: string): boolean => {
      visited.add(nodeId)
      recursionStack.add(nodeId)
      path.push(nodeId)

      const neighbors = adjacency.get(nodeId) || []
      for (const neighbor of neighbors) {
        if (!visited.has(neighbor)) {
          if (dfs(neighbor)) return true
        } else if (recursionStack.has(neighbor)) {
          // Found a cycle
          const cycleStartIndex = path.indexOf(neighbor)
          const cycle = path.slice(cycleStartIndex)
          cycles.push([...cycle, neighbor])

          if (cycles.length >= maxCycles) return true
        }
      }

      path.pop()
      recursionStack.delete(nodeId)
      return false
    }

    for (const nodeId of state.nodes.keys()) {
      if (!visited.has(nodeId)) {
        if (dfs(nodeId)) break
      }
    }

    return cycles
  }
}

/**
 * Fast check if adding an edge would create a cycle.
 * Use this for real-time validation before edge creation.
 */
export function wouldCreateCycle(state: GraphState, sourceId: string, targetId: string): boolean {
  // Self-loop always creates a cycle
  if (sourceId === targetId) return true

  // If target can reach source, adding source->target creates a cycle
  return canReach(state, targetId, sourceId)
}

/**
 * Check if we can reach 'to' from 'from' following directed edges
 */
function canReach(state: GraphState, from: string, to: string): boolean {
  if (from === to) return true

  const visited = new Set<string>()
  const queue: string[] = [from]
  const adjacency = buildAdjacencyList(state)

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current === to) return true
    if (visited.has(current)) continue
    visited.add(current)

    const neighbors = adjacency.get(current) || []
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor)
      }
    }
  }

  return false
}
