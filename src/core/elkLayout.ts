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
  PORT_CONSTRAINTS: 'org.eclipse.elk.portConstraints'
} as const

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
 * Apply ELK auto-layout to graph nodes
 * @param state - Current graph state with nodes and edges
 * @param options - Layout configuration options
 * @returns Record mapping node IDs to their new positions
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

  const elkNodes: ElkNode[] = state.nodes.map(n => {
    const node: ElkNode = {
      id: n.id,
      width: 220,
      height: 64
    }

    // Only apply port constraints for non-radial algorithms to avoid freezing
    if (algorithm !== 'radial') {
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
  const layoutOptions: Record<string, string> = {
    [ELK_OPTIONS.ALGORITHM]: algorithm,
    [ELK_OPTIONS.DIRECTION]: direction,
    [ELK_OPTIONS.NODE_SPACING]: String(nodeSpacing),
    [ELK_OPTIONS.EDGE_ROUTING]: edgeRouting
  }

  // Algorithm-specific options
  if (algorithm === 'layered') {
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions[ELK_OPTIONS.FIXED_ALIGNMENT] = 'BALANCED'
  } else if (algorithm === 'force') {
    layoutOptions[ELK_OPTIONS.FORCE_REPULSION] = '200'
  } else if (algorithm === 'radial') {
    // elk.radial.radius - removed to prevent freezing/bad layout issues
    // Let ELK handle the default radius
  }

  const g = await elk.layout({
    id: 'root',
    layoutOptions,
    children: elkNodes,
    edges: elkEdges
  })

  // map id -> position
  const pos: Record<string, { x: number, y: number }> = {}
  g.children?.forEach(c => {
    pos[c.id] = { x: c.x ?? 0, y: c.y ?? 0 }
  })
  return pos
}
