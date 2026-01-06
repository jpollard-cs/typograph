/**
 * Validation layer for graph constraints.
 * Technology-agnostic - works with any ICollaborativeDocument implementation.
 */

import type { GraphState, EdgeDTO } from '../collaboration/CollaborativeDocument'
import type { NodeDTO } from '../models/Node'

// ============================================================================
// Validation Error Types
// ============================================================================

export interface ValidationError {
  /** Machine-readable error code */
  code: string
  /** i18n key for localized message */
  messageKey: string
  /** Parameters for message interpolation */
  params: Record<string, string>
  /** Error severity */
  severity: 'error' | 'warning'
  /** Affected node IDs */
  nodeIds?: string[]
  /** Affected edge IDs */
  edgeIds?: string[]
}

// ============================================================================
// Validator Interface
// ============================================================================

export interface GraphValidator {
  /** Unique name for this validator */
  name: string
  /** Validate the graph state and return any errors */
  validate(state: GraphState): ValidationError[]
}

// ============================================================================
// Validation Service
// ============================================================================

export class ValidationService {
  private readonly validators: GraphValidator[] = []

  /**
   * Register a validator
   */
  register(validator: GraphValidator): void {
    // Avoid duplicates
    if (!this.validators.some((v) => v.name === validator.name)) {
      this.validators.push(validator)
    }
  }

  /**
   * Unregister a validator by name
   */
  unregister(name: string): void {
    const index = this.validators.findIndex((v) => v.name === name)
    if (index !== -1) {
      this.validators.splice(index, 1)
    }
  }

  /**
   * Validate the graph state against all registered validators
   */
  validate(state: GraphState): ValidationError[] {
    return this.validators.flatMap((v) => {
      try {
        return v.validate(state)
      } catch (error) {
        console.error(`Validator "${v.name}" threw an error:`, error)
        return []
      }
    })
  }

  /**
   * Get all registered validator names
   */
  getValidatorNames(): string[] {
    return this.validators.map((v) => v.name)
  }
}

// ============================================================================
// Helper Types for Validators
// ============================================================================

export interface GraphConstraints {
  /** If false, prevents creation of edges that would form cycles (enforces DAG) */
  allowCycles?: boolean
  /** If true, requires all nodes to be in one strongly connected component */
  requireStronglyConnected?: boolean
  /** Maximum depth of nested subgraphs (parent-child hierarchy) */
  maxNestingDepth?: number
  /** Allowed connection types between node types */
  allowedConnections?: Array<{
    sourceType: string
    targetType: string
  }>
}

/**
 * Build an adjacency list from graph state
 */
export function buildAdjacencyList(state: GraphState): Map<string, string[]> {
  const adjacency = new Map<string, string[]>()

  // Initialize all nodes
  for (const nodeId of state.nodes.keys()) {
    adjacency.set(nodeId, [])
  }

  // Add edges
  for (const edge of state.edges.values()) {
    const direction = edge.style?.arrowDirection || 'to-target'
    const source = edge.source
    const target = edge.target

    if (direction === 'to-target' || direction === 'both') {
      const neighbors = adjacency.get(source)
      if (neighbors) {
        neighbors.push(target)
      }
    }

    if (direction === 'to-source' || direction === 'both') {
      const neighbors = adjacency.get(target)
      if (neighbors) {
        neighbors.push(source)
      }
    }
  }

  return adjacency
}

/**
 * Get node by ID with type safety
 */
export function getNode(state: GraphState, id: string): NodeDTO | undefined {
  return state.nodes.get(id)
}

/**
 * Get edge by ID with type safety
 */
export function getEdge(state: GraphState, id: string): EdgeDTO | undefined {
  return state.edges.get(id)
}
