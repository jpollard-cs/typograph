import { Node } from '../modules/diagram/domain/models/Node'

/**
 * DAG (Directed Acyclic Graph) validation utilities for group containment hierarchy.
 *
 * The containment hierarchy forms a tree (special case of DAG where each node has at most one parent).
 * These utilities ensure the hierarchy remains acyclic and enable efficient subtree processing.
 */

/**
 * Check if adding a parent-child relationship would create a cycle in the containment hierarchy.
 *
 * @param nodeId - The node that would become a child
 * @param newParentId - The proposed parent
 * @param nodes - All nodes in the graph
 * @returns true if this would create a cycle, false if safe
 *
 * @example
 * // If Group A contains Group B, trying to make A a child of B would create a cycle
 * wouldCreateContainmentCycle('groupA', 'groupB', nodes) // true
 */
export function wouldCreateContainmentCycle(
  nodeId: string,
  newParentId: string,
  nodes: Node[]
): boolean {
  // Walk up from newParentId to see if we encounter nodeId
  let current = newParentId
  const visited = new Set<string>()

  while (current) {
    if (current === nodeId) {
      // Found nodeId in the ancestor chain - this would create a cycle!
      return true
    }

    if (visited.has(current)) {
      // We've already checked this path (shouldn't happen in a valid tree, but defensive)
      break
    }
    visited.add(current)

    // Move up to the parent
    const parent = nodes.find((n) => n.id.toString() === current)
    current = parent?.parentId || ''
  }

  return false
}

/**
 * Get all ancestor groups of a node (parent, grandparent, etc.)
 *
 * @param nodeId - The node to find ancestors for
 * @param nodes - All nodes in the graph
 * @returns Array of ancestor node IDs, ordered from immediate parent to root
 *
 * @example
 * // If Node A is in Group B, which is in Group C
 * getAncestors('nodeA', nodes) // ['groupB', 'groupC']
 */
export function getAncestors(nodeId: string, nodes: Node[]): string[] {
  const ancestors: string[] = []
  let current = nodes.find((n) => n.id.toString() === nodeId)?.parentId

  while (current) {
    ancestors.push(current)
    const parent = nodes.find((n) => n.id.toString() === current)
    current = parent?.parentId
  }

  return ancestors
}

/**
 * Get all descendant nodes (children, grandchildren, etc.)
 *
 * @param nodeId - The root of the subtree
 * @param nodes - All nodes in the graph
 * @returns Array of all descendant nodes
 *
 * @example
 * // If Group A contains Node B and Group C, and Group C contains Node D
 * getDescendants('groupA', nodes) // [nodeB, groupC, nodeD]
 */
export function getDescendants(nodeId: string, nodes: Node[]): Node[] {
  const descendants: Node[] = []
  const queue = [nodeId]

  while (queue.length > 0) {
    const current = queue.shift()!
    const children = nodes.filter((n) => n.parentId === current)
    descendants.push(...children)
    queue.push(...children.map((c) => c.id.toString()))
  }

  return descendants
}

/**
 * Get the complete subtree rooted at a node (includes the node itself and all descendants)
 *
 * @param nodeId - The root of the subtree
 * @param nodes - All nodes in the graph
 * @returns Array containing the root node and all descendants
 *
 * @example
 * // Get all nodes in a group's subtree for scoped layout
 * const subtree = getSubtree('groupA', nodes)
 * applyLayoutToSubtree(subtree)
 */
export function getSubtree(nodeId: string, nodes: Node[]): Node[] {
  const node = nodes.find((n) => n.id.toString() === nodeId)
  if (!node) return []

  return [node, ...getDescendants(nodeId, nodes)]
}

/**
 * Get all root nodes (nodes with no parent)
 *
 * @param nodes - All nodes in the graph
 * @returns Array of root nodes
 */
export function getRootNodes(nodes: Node[]): Node[] {
  return nodes.filter((n) => !n.parentId)
}

/**
 * Get the immediate children of a node
 *
 * @param nodeId - The parent node
 * @param nodes - All nodes in the graph
 * @returns Array of direct children
 */
export function getChildren(nodeId: string, nodes: Node[]): Node[] {
  return nodes.filter((n) => n.parentId === nodeId)
}

/**
 * Get the depth of a node in the containment hierarchy (0 for root nodes)
 *
 * @param nodeId - The node to measure depth for
 * @param nodes - All nodes in the graph
 * @returns The depth (number of ancestors)
 */
export function getNodeDepth(nodeId: string, nodes: Node[]): number {
  return getAncestors(nodeId, nodes).length
}

/**
 * Detect cycles in the containment hierarchy.
 * This should never happen if validation is working, but useful for debugging.
 *
 * @param nodes - All nodes in the graph
 * @returns Array of cycle paths, where each path is an array of node IDs forming a cycle
 */
export function detectContainmentCycles(nodes: Node[]): string[][] {
  const cycles: string[][] = []
  const visited = new Set<string>()
  const recursionStack = new Set<string>()

  function dfs(nodeId: string, path: string[]): void {
    if (recursionStack.has(nodeId)) {
      // Found a cycle!
      const cycleStart = path.indexOf(nodeId)
      const cycle = path.slice(cycleStart)
      cycles.push([...cycle, nodeId])
      return
    }

    if (visited.has(nodeId)) {
      return
    }

    visited.add(nodeId)
    recursionStack.add(nodeId)
    path.push(nodeId)

    // Visit children
    const children = getChildren(nodeId, nodes)
    for (const child of children) {
      dfs(child.id.toString(), path)
    }

    path.pop()
    recursionStack.delete(nodeId)
  }

  // Start DFS from each root node
  const roots = getRootNodes(nodes)
  for (const root of roots) {
    dfs(root.id.toString(), [])
  }

  return cycles
}

/**
 * Check if a node is an ancestor of another node
 *
 * @param ancestorId - The potential ancestor
 * @param descendantId - The potential descendant
 * @param nodes - All nodes in the graph
 * @returns true if ancestorId is in the ancestor chain of descendantId
 */
export function isAncestorOf(ancestorId: string, descendantId: string, nodes: Node[]): boolean {
  const ancestors = getAncestors(descendantId, nodes)
  return ancestors.includes(ancestorId)
}

/**
 * Find the lowest common ancestor of two nodes
 *
 * @param nodeId1 - First node
 * @param nodeId2 - Second node
 * @param nodes - All nodes in the graph
 * @returns The ID of the lowest common ancestor, or null if no common ancestor
 */
export function findLowestCommonAncestor(
  nodeId1: string,
  nodeId2: string,
  nodes: Node[]
): string | null {
  const ancestors1 = new Set([nodeId1, ...getAncestors(nodeId1, nodes)])
  const ancestors2 = [nodeId2, ...getAncestors(nodeId2, nodes)]

  // Find the first (lowest) common ancestor
  for (const ancestor of ancestors2) {
    if (ancestors1.has(ancestor)) {
      return ancestor
    }
  }

  return null
}
