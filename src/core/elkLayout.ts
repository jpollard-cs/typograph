import ELK, { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'
import type { TGraphState, TLayoutAlgorithm, TLayoutDirection, TEdgeRouting } from './graphSchema'

const elk = new ELK()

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

  const elkNodes: ElkNode[] = state.nodes.map(n => ({
    id: n.id,
    width: 220,
    height: 64,
    layoutOptions: {
      'org.eclipse.elk.portConstraints': 'FIXED_SIDE'
    }
  }))

  const nodeIds = new Set(state.nodes.map(n => n.id))
  const validEdges = state.edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target))

  const elkEdges: ElkExtendedEdge[] = validEdges.map(e => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target]
  }))

  // Build layout options based on configuration
  const layoutOptions: Record<string, string> = {
    'elk.algorithm': algorithm,
    'elk.direction': direction,
    'elk.spacing.nodeNode': String(nodeSpacing),
    'elk.edgeRouting': edgeRouting
  }

  // Algorithm-specific options
  if (algorithm === 'layered') {
    layoutOptions['elk.layered.spacing.nodeNodeBetweenLayers'] = String(layerSpacing)
    layoutOptions['elk.layered.nodePlacement.bk.fixedAlignment'] = 'BALANCED'
  } else if (algorithm === 'force') {
    layoutOptions['elk.force.repulsion'] = '200'
  } else if (algorithm === 'radial') {
    layoutOptions['elk.radial.radius'] = '200'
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
