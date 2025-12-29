import ELK, { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { TGraphState, TLayoutAlgorithm, TLayoutDirection, TEdgeRouting } from './graphSchema'

const elk = new ELK()

// ELK layout option keys as constants to prevent typos
const ELK_OPTIONS = {
  ALGORITHM: 'elk.algorithm',
  DIRECTION: 'elk.direction',
  NODE_SPACING: 'elk.spacing.nodeNode',
  EDGE_ROUTING: 'elk.edgeRouting',
  LAYER_SPACING: 'elk.layered.spacing.nodeNodeBetweenLayers',
  FIXED_ALIGNMENT: 'elk.layered.nodePlacement.bk.fixedAlignment',
  FORCE_REPULSION: 'elk.force.repulsion',
  RADIAL_RADIUS: 'elk.radial.radius',
  RADIAL_CENTER_ON_ROOT: 'elk.radial.centerOnRoot',
  RADIAL_COMPACTOR: 'elk.radial.compactor',
  PORT_CONSTRAINTS: 'org.eclipse.elk.portConstraints'
} as const

// Maximum nodes for potentially slow algorithms
const MAX_NODES_FOR_SLOW_ALGORITHMS: Record<string, number> = {
  radial: 20,   // Radial can hang with complex graphs
  stress: 30,   // Stress is O(n²) or worse
  force: 50,    // Force can be slow on large graphs
}

// Map our algorithm names to ELK algorithm identifiers
// ELK requires fully qualified algorithm IDs
const ELK_ALGORITHM_MAP: Record<TLayoutAlgorithm, string> = {
  layered: 'org.eclipse.elk.layered',
  tree: 'org.eclipse.elk.mrtree',      // ELK doesn't have 'tree', use mrtree
  mrtree: 'org.eclipse.elk.mrtree',
  force: 'org.eclipse.elk.force',
  radial: 'org.eclipse.elk.radial',
  stress: 'org.eclipse.elk.stress',
  box: 'org.eclipse.elk.box',
}

// Timeout for layout operations (prevents browser freeze)
// Note: This doesn't actually work for blocking operations like ELK,
// but provides a fallback for async issues
const LAYOUT_TIMEOUT_MS = 10000

/**
 * Layout configuration options for ELK auto-layout
 */
export interface LayoutOptions {
  /** ELK layout algorithm to use (default: 'layered') */
  algorithm?: TLayoutAlgorithm
  /** Flow direction for hierarchical layouts (default: 'RIGHT') */
  direction?: TLayoutDirection
  /** Edge routing style (default: 'ORTHOGONAL') */
  edgeRouting?: TEdgeRouting
  /** Spacing between nodes in pixels (default: 80) */
  nodeSpacing?: number
  /** Spacing between layers in pixels (default: 100) */
  layerSpacing?: number
}

/**
 * Helper to run a promise with a timeout
 */
function withTimeout<T>(promise: Promise<T>, ms: number, errorMsg: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => 
      setTimeout(() => reject(new Error(errorMsg)), ms)
    )
  ])
}

/**
 * Apply ELK auto-layout to graph nodes
 * @param state - Current graph state with nodes and edges
 * @param options - Layout configuration options
 * @returns Record mapping node IDs to their new positions
 * @throws Error if layout times out or fails
 */
export async function elkLayout(
  state: TGraphState,
  options: LayoutOptions = {}
): Promise<Record<string, { x: number, y: number }>> {
  const {
    algorithm = 'layered',
    direction = 'RIGHT',
    edgeRouting = 'ORTHOGONAL',
    nodeSpacing = 80,
    layerSpacing = 100
  } = options

  // For empty graphs, return empty positions
  if (state.nodes.length === 0) {
    return {}
  }

  // Check if this algorithm is safe for the number of nodes
  const maxNodes = MAX_NODES_FOR_SLOW_ALGORITHMS[algorithm]
  if (maxNodes && state.nodes.length > maxNodes) {
    throw new Error(
      `The "${algorithm}" algorithm is limited to ${maxNodes} nodes to prevent browser freezing. ` +
      `Your graph has ${state.nodes.length} nodes. Please use "layered" or "tree" for larger graphs.`
    )
  }

  // Estimate node size based on label and expanded state
  // This could be enhanced to measure actual rendered size
  const estimateNodeSize = (n: any) => {
    const baseWidth = 220
    const baseHeight = 64
    // If node has description and might be expanded, allocate more space
    const hasDescription = !!(n.data as any)?.description
    return {
      width: baseWidth,
      height: hasDescription ? Math.max(baseHeight, 100) : baseHeight
    }
  }

  const elkNodes: ElkNode[] = state.nodes.map(n => {
    const size = estimateNodeSize(n)
    const node: ElkNode = {
      id: n.id,
      width: size.width,
      height: size.height
    }

    // Only apply port constraints for hierarchical algorithms where direction matters
    // 'layered', 'tree', 'mrtree' benefit from fixed side ports.
    // 'force', 'radial', 'stress', 'box' are better left unconstrained to avoid conflicts/freezes.
    const hierarchicalAlgorithms = ['layered', 'tree', 'mrtree']
    if (algorithm && hierarchicalAlgorithms.includes(algorithm)) {
      node.layoutOptions = {
        [ELK_OPTIONS.PORT_CONSTRAINTS]: 'FIXED_SIDE'
      }
    }

    return node
  })

  const nodeIds = new Set(state.nodes.map(n => n.id))
  const validEdges = state.edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target))

  const elkEdges: ElkExtendedEdge[] = validEdges.map(e => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target]
  }))

  // Build layout options based on configuration
  // Use the mapped ELK algorithm ID (e.g., 'layered' -> 'org.eclipse.elk.layered')
  const elkAlgorithmId = ELK_ALGORITHM_MAP[algorithm] || `org.eclipse.elk.${algorithm}`
  
  const layoutOptions: Record<string, string> = {
    [ELK_OPTIONS.ALGORITHM]: elkAlgorithmId,
    [ELK_OPTIONS.NODE_SPACING]: String(nodeSpacing),
    [ELK_OPTIONS.EDGE_ROUTING]: edgeRouting
  }

  // Algorithm-specific options
  if (algorithm === 'layered') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions[ELK_OPTIONS.FIXED_ALIGNMENT] = 'BALANCED'
  } else if (algorithm === 'tree' || algorithm === 'mrtree') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
  } else if (algorithm === 'force') {
    layoutOptions[ELK_OPTIONS.FORCE_REPULSION] = '200'
  } else if (algorithm === 'radial') {
    // Radial layout doesn't use direction in the same way
    // Set center on root to true for better hub-spoke layouts
    layoutOptions[ELK_OPTIONS.RADIAL_CENTER_ON_ROOT] = 'true'
    // Use NONE compactor to avoid potential infinite loops
    layoutOptions[ELK_OPTIONS.RADIAL_COMPACTOR] = 'NONE'
    // Use larger spacing for radial to prevent overlap
    layoutOptions[ELK_OPTIONS.NODE_SPACING] = String(Math.max(nodeSpacing, 150))
  } else if (algorithm === 'stress') {
    // Stress layout works well with default settings
    layoutOptions[ELK_OPTIONS.NODE_SPACING] = String(Math.max(nodeSpacing, 100))
  }
  // box algorithm uses defaults

  try {
    const g = await withTimeout(
      elk.layout({
        id: 'root',
        layoutOptions,
        children: elkNodes,
        edges: elkEdges
      }),
      LAYOUT_TIMEOUT_MS,
      `Layout algorithm "${algorithm}" timed out after ${LAYOUT_TIMEOUT_MS / 1000}s. Try a different algorithm.`
    )

    // map id -> position
    const pos: Record<string, { x: number, y: number }> = {}
    g.children?.forEach(c => {
      pos[c.id] = { x: c.x ?? 0, y: c.y ?? 0 }
    })
    return pos
  } catch (error) {
    console.error('Layout failed:', error)
    throw error
  }
}
