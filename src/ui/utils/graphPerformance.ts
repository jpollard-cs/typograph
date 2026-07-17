export const LARGE_GRAPH_NODE_THRESHOLD = 250

export function isLargeGraph(nodeCount: number): boolean {
  return nodeCount >= LARGE_GRAPH_NODE_THRESHOLD
}

export function shouldAutoFitGraph(nodeCount: number): boolean {
  return nodeCount > 0 && !isLargeGraph(nodeCount)
}
