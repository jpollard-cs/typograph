/**
 * Lineage Utilities
 *
 * Pure functions for calculating upstream/downstream lineage of nodes
 * and determining visibility when in lineage mode.
 */

export interface LineageNode {
  id: string
  parentId?: string
}

export interface LineageEdge {
  id: string
  source: string
  target: string
  /** Optional arrow direction - 'both' creates edges in both directions */
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
}

export interface LineageResult {
  /** All nodes that should be visible (lineage nodes + containing groups) */
  visibleNodeIds: Set<string>
  /** Just the lineage nodes (excluding groups) */
  lineageNodeIds: Set<string>
}

/**
 * Find all upstream (ancestor) nodes via edges.
 * Upstream = nodes that can reach the target node via directed edges.
 *
 * @param nodeId - The target node to find ancestors for
 * @param edges - All edges in the graph
 * @returns Set of node IDs that are upstream of the target
 */
export function getUpstreamNodes(nodeId: string, edges: LineageEdge[]): Set<string> {
  const upstream = new Set<string>()
  const visited = new Set<string>()

  // Build reverse adjacency respecting arrowDirection
  // Upstream = nodes that flow INTO this node
  const reverseAdj = new Map<string, string[]>()
  for (const edge of edges) {
    const dir = edge.arrowDirection ?? 'to-target'

    // Flow from source -> target (default)
    if (dir === 'to-target' || dir === 'both') {
      const parents = reverseAdj.get(edge.target) || []
      parents.push(edge.source)
      reverseAdj.set(edge.target, parents)
    }

    // Flow from target -> source (reversed)
    if (dir === 'to-source' || dir === 'both') {
      const parents = reverseAdj.get(edge.source) || []
      parents.push(edge.target)
      reverseAdj.set(edge.source, parents)
    }
    // 'none' = no directional flow, skip
  }

  // BFS from target going upstream
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()!
    if (visited.has(current)) continue
    visited.add(current)

    const parents = reverseAdj.get(current) || []
    for (const parent of parents) {
      if (!visited.has(parent)) {
        upstream.add(parent)
        queue.push(parent)
      }
    }
  }

  return upstream
}

/**
 * Find all downstream (descendant) nodes via edges.
 * Downstream = nodes that can be reached from the source node via directed edges.
 *
 * @param nodeId - The source node to find descendants for
 * @param edges - All edges in the graph
 * @returns Set of node IDs that are downstream of the source
 */
export function getDownstreamNodes(nodeId: string, edges: LineageEdge[]): Set<string> {
  const downstream = new Set<string>()
  const visited = new Set<string>()

  // Build forward adjacency respecting arrowDirection
  // Downstream = nodes that this node flows INTO
  const forwardAdj = new Map<string, string[]>()
  for (const edge of edges) {
    const dir = edge.arrowDirection ?? 'to-target'

    // Flow from source -> target (default)
    if (dir === 'to-target' || dir === 'both') {
      const children = forwardAdj.get(edge.source) || []
      children.push(edge.target)
      forwardAdj.set(edge.source, children)
    }

    // Flow from target -> source (reversed)
    if (dir === 'to-source' || dir === 'both') {
      const children = forwardAdj.get(edge.target) || []
      children.push(edge.source)
      forwardAdj.set(edge.target, children)
    }
    // 'none' = no directional flow, skip
  }

  // BFS from source going downstream
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()!
    if (visited.has(current)) continue
    visited.add(current)

    const children = forwardAdj.get(current) || []
    for (const child of children) {
      if (!visited.has(child)) {
        downstream.add(child)
        queue.push(child)
      }
    }
  }

  return downstream
}

/**
 * Find all groups that contain any of the visible nodes.
 * This includes transitive containment (groups containing groups that contain visible nodes).
 *
 * @param visibleNodes - Set of node IDs that should be visible
 * @param allNodes - All nodes in the graph
 * @returns Set of group node IDs that should remain visible
 */
export function getVisibleGroups(visibleNodes: Set<string>, allNodes: LineageNode[]): Set<string> {
  const visibleGroups = new Set<string>()

  // Build a map of node ID to node for fast lookup
  const nodeMap = new Map<string, LineageNode>()
  for (const node of allNodes) {
    nodeMap.set(node.id, node)
  }

  // For each visible node, walk up parent chain and mark all groups as visible
  for (const nodeId of visibleNodes) {
    let current = nodeMap.get(nodeId)
    while (current?.parentId) {
      visibleGroups.add(current.parentId)
      current = nodeMap.get(current.parentId)
    }
  }

  return visibleGroups
}

/**
 * Check if the graph is a DAG (Directed Acyclic Graph).
 * Uses DFS with recursion stack to detect cycles.
 * Handles arrowDirection to properly detect bidirectional edges as cycles.
 *
 * @param edges - All edges in the graph
 * @returns true if the graph is a DAG (no cycles), false otherwise
 */
export function isDAG(edges: LineageEdge[]): boolean {
  // Build forward adjacency list, respecting arrowDirection
  // This mirrors the logic in ValidationService.buildAdjacencyList
  const adjacency = new Map<string, string[]>()
  const allNodes = new Set<string>()

  for (const edge of edges) {
    allNodes.add(edge.source)
    allNodes.add(edge.target)

    const direction = edge.arrowDirection || 'to-target'

    // Add edge from source to target
    if (direction === 'to-target' || direction === 'both') {
      const targets = adjacency.get(edge.source) || []
      targets.push(edge.target)
      adjacency.set(edge.source, targets)
    }

    // Add edge from target to source (reverse direction)
    if (direction === 'to-source' || direction === 'both') {
      const sources = adjacency.get(edge.target) || []
      sources.push(edge.source)
      adjacency.set(edge.target, sources)
    }
  }

  const visited = new Set<string>()
  const recursionStack = new Set<string>()

  function hasCycle(nodeId: string): boolean {
    visited.add(nodeId)
    recursionStack.add(nodeId)

    const neighbors = adjacency.get(nodeId) || []
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (hasCycle(neighbor)) return true
      } else if (recursionStack.has(neighbor)) {
        return true // Back edge found = cycle
      }
    }

    recursionStack.delete(nodeId)
    return false
  }

  for (const nodeId of allNodes) {
    if (!visited.has(nodeId)) {
      if (hasCycle(nodeId)) return false
    }
  }

  return true
}

/**
 * Compute the full visibility set for lineage mode.
 * Includes the target node, its lineage, and all containing groups.
 *
 * @param nodeId - The node to show lineage for
 * @param direction - 'upstream' for ancestors, 'downstream' for descendants
 * @param nodes - All nodes in the graph
 * @param edges - All edges in the graph
 * @returns LineageResult with visible node IDs and pure lineage node IDs
 */
export function computeLineageVisibility(
  nodeId: string,
  direction: 'upstream' | 'downstream',
  nodes: LineageNode[],
  edges: LineageEdge[]
): LineageResult {
  // Get lineage nodes based on direction
  const lineageNodeIds =
    direction === 'upstream' ? getUpstreamNodes(nodeId, edges) : getDownstreamNodes(nodeId, edges)

  // Always include the target node itself
  lineageNodeIds.add(nodeId)

  // Find all groups that contain any lineage node
  const visibleGroups = getVisibleGroups(lineageNodeIds, nodes)

  // Combine lineage nodes and visible groups
  const visibleNodeIds = new Set([...lineageNodeIds, ...visibleGroups])

  return {
    visibleNodeIds,
    lineageNodeIds,
  }
}
