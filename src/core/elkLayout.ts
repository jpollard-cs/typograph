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
  PORT_CONSTRAINTS: 'org.eclipse.elk.portConstraints',
} as const

// Maximum nodes for potentially slow algorithms
const MAX_NODES_FOR_SLOW_ALGORITHMS: Record<string, number> = {
  radial: 20, // Radial can hang with complex graphs
  stress: 30, // Stress is O(n²) or worse
  force: 50, // Force can be slow on large graphs
}

// Map our algorithm names to ELK algorithm identifiers
// ELK requires fully qualified algorithm IDs
const ELK_ALGORITHM_MAP: Record<TLayoutAlgorithm, string> = {
  layered: 'org.eclipse.elk.layered',
  tree: 'org.eclipse.elk.mrtree', // ELK doesn't have 'tree', use mrtree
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
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(errorMsg)), ms)),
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
): Promise<{
  positions: Record<string, { x: number; y: number; width?: number; height?: number }>
  edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }>
}> {
  const {
    algorithm = 'layered',
    direction = 'RIGHT',
    edgeRouting = 'ORTHOGONAL',
    nodeSpacing = 80,
    layerSpacing = 100,
  } = options

  // For empty graphs, return empty positions
  if (state.nodes.length === 0) {
    return { positions: {}, edgeHandles: {} }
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
  const estimateNodeSize = (n: { data?: { description?: string } }) => {
    const baseWidth = 220
    const baseHeight = 64
    // If node has description and might be expanded, allocate more space
    const hasDescription = !!n.data?.description
    return {
      width: baseWidth,
      height: hasDescription ? Math.max(baseHeight, 100) : baseHeight,
    }
  }

  // Build a map of parent -> children for hierarchical layout
  const childrenByParent = new Map<string | undefined, typeof state.nodes>()
  for (const n of state.nodes) {
    const parentId = n.parentId || undefined
    if (!childrenByParent.has(parentId)) {
      childrenByParent.set(parentId, [])
    }
    childrenByParent.get(parentId)!.push(n)
  }

  // Recursive function to build ELK node tree
  const buildElkNode = (n: (typeof state.nodes)[0]): ElkNode => {
    const size = estimateNodeSize(n)
    const children = childrenByParent.get(n.id) || []
    const isGroup = n.type === 'group' || children.length > 0

    // Properties are in data object in GraphNode schema
    const nodeWidth = n.data?.width
    const nodeHeight = n.data?.height

    const node: ElkNode = {
      id: n.id,
      width: isGroup ? Math.max(nodeWidth || size.width, 300) : nodeWidth || size.width,
      height: isGroup ? Math.max(nodeHeight || size.height, 200) : nodeHeight || size.height,
    }

    // Only apply port constraints for hierarchical algorithms where direction matters
    // 'layered', 'tree', 'mrtree' benefit from fixed side ports.
    // 'force', 'radial', 'stress', 'box' are better left unconstrained to avoid conflicts/freezes.
    const hierarchicalAlgorithms = ['layered', 'tree', 'mrtree']
    if (algorithm && hierarchicalAlgorithms.includes(algorithm)) {
      node.layoutOptions = {
        [ELK_OPTIONS.PORT_CONSTRAINTS]: 'FIXED_SIDE',
      }
    }

    // If this node has children, recursively add them
    if (children.length > 0) {
      node.children = children.map(buildElkNode)
      // Groups need padding for header and border
      // Increased padding for better visual separation
      node.layoutOptions = {
        ...node.layoutOptions,
        'elk.padding': '[top=60,left=24,bottom=24,right=24]',
        // Use INCLUDE_CHILDREN to layout children within parent
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        // Ensure direction is propagated to children layouts
        'elk.direction': direction || 'RIGHT',
        // Explicit spacing for nodes inside groups
        'elk.spacing.nodeNode': '60',
        'elk.spacing.nodeNodeBetweenLayers': '80',
      }
    }

    return node
  }

  // Build top-level nodes (nodes without a parent)
  const topLevelNodes = childrenByParent.get(undefined) || []
  const elkNodes: ElkNode[] = topLevelNodes.map(buildElkNode)

  const nodeIds = new Set(state.nodes.map((n) => n.id))
  const validEdges = state.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))

  const elkEdges: ElkExtendedEdge[] = validEdges.map((e) => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target],
  }))

  // Build layout options based on configuration
  // Use the mapped ELK algorithm ID (e.g., 'layered' -> 'org.eclipse.elk.layered')
  const elkAlgorithmId = ELK_ALGORITHM_MAP[algorithm] || `org.eclipse.elk.${algorithm}`

  const layoutOptions: Record<string, string> = {
    [ELK_OPTIONS.ALGORITHM]: elkAlgorithmId,
    [ELK_OPTIONS.NODE_SPACING]: String(nodeSpacing),
    [ELK_OPTIONS.EDGE_ROUTING]: edgeRouting,
  }

  // Algorithm-specific options
  if (algorithm === 'layered') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions[ELK_OPTIONS.FIXED_ALIGNMENT] = 'BALANCED'
    layoutOptions['org.eclipse.elk.hierarchyHandling'] = 'INCLUDE_CHILDREN'
    // Enable cycle breaking for cyclic graphs
    layoutOptions['elk.layered.cycleBreaking.strategy'] = 'GREEDY'
  } else if (algorithm === 'tree' || algorithm === 'mrtree') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions['org.eclipse.elk.hierarchyHandling'] = 'INCLUDE_CHILDREN'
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
        edges: elkEdges,
      }),
      LAYOUT_TIMEOUT_MS,
      `Layout algorithm "${algorithm}" timed out after ${LAYOUT_TIMEOUT_MS / 1000}s. Try a different algorithm.`
    )

    // Recursively extract positions from the ELK result
    // For nested nodes, ELK gives positions relative to their parent
    const pos: Record<string, { x: number; y: number; width?: number; height?: number }> = {}

    // Also build a map of absolute node bounds for edge handle calculation
    const absoluteBounds = new Map<
      string,
      { x: number; y: number; width: number; height: number }
    >()

    const extractPositions = (elkNode: ElkNode, parentX = 0, parentY = 0) => {
      // Current node position relative to parent
      const relativeX = elkNode.x ?? 0
      const relativeY = elkNode.y ?? 0

      // Absolute position for this node
      const absX = parentX + relativeX
      const absY = parentY + relativeY

      // Store React Flow position (relative)
      // Capturing width/height as ELK may have resized groups
      pos[elkNode.id] = {
        x: relativeX,
        y: relativeY,
        width: elkNode.width,
        height: elkNode.height,
      }

      // Store absolute bounds for handle calculation
      absoluteBounds.set(elkNode.id, {
        x: absX,
        y: absY,
        width: elkNode.width ?? 0,
        height: elkNode.height ?? 0,
      })

      // Recursively extract child positions
      if (elkNode.children) {
        for (const child of elkNode.children) {
          extractPositions(child, absX, absY)
        }
      }
    }

    // Extract positions from top-level nodes
    g.children?.forEach((c) => extractPositions(c, 0, 0))

    // Calculate optimal handles for edges based on routing
    const edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }> = {}

    if (g.edges) {
      for (const e of g.edges) {
        // Sections contain routing points
        const sections = e.sections
        if (sections && sections.length > 0) {
          const edge = e
          const section = sections[0]

          const sourceNodeAbsolute = absoluteBounds.get(edge.sources[0])
          const targetNodeAbsolute = absoluteBounds.get(edge.targets[0])

          if (sourceNodeAbsolute && targetNodeAbsolute) {
            const startPoint = section.startPoint
            const endPoint = section.endPoint

            // Helper to determine side based on angle from center
            const getSideForPoint = (
              px: number,
              py: number,
              bounds: { x: number; y: number; width: number; height: number },
              type: 'source' | 'target'
            ) => {
              const cx = bounds.x + bounds.width / 2
              const cy = bounds.y + bounds.height / 2

              const dx = px - cx
              const dy = py - cy

              const angle = Math.atan2(dy, dx) * (180 / Math.PI)

              let side = 'right'
              if (angle > 45 && angle <= 135) side = 'bottom'
              else if (angle > 135 || angle <= -135) side = 'left'
              else if (angle > -135 && angle <= -45) side = 'top'

              return `${type}-${side}`
            }

            const sourceSide = getSideForPoint(
              startPoint.x,
              startPoint.y,
              sourceNodeAbsolute,
              'source'
            )
            const targetSide = getSideForPoint(endPoint.x, endPoint.y, targetNodeAbsolute, 'target')

            edgeHandles[edge.id] = {
              sourceHandle: sourceSide,
              targetHandle: targetSide,
            }
          } else {
            console.warn(`[ELK] Missing bounds for edge ${edge.id} source/target`)
          }
        }
      }
    }

    return { positions: pos, edgeHandles }
  } catch (error) {
    console.error('Layout failed:', error)
    throw error
  }
}

// ============================================
// WEB WORKER-BASED LAYOUT (Off Main Thread)
// ============================================

/**
 * Worker manager for ELK layout operations
 * Manages worker lifecycle and message passing
 */
class ElkWorkerManager {
  private worker: Worker | null = null
  private pendingRequests = new Map<
    string,
    {
      resolve: (value: ElkNode) => void
      reject: (error: Error) => void
    }
  >()
  private requestId = 0
  private isReady = false

  /**
   * Initialize the worker (lazy loading)
   */
  private async getWorker(): Promise<Worker> {
    if (this.worker && this.isReady) {
      return this.worker
    }

    return new Promise((resolve, reject) => {
      try {
        // Vite worker import syntax
        this.worker = new Worker(new URL('./elkLayout.worker.ts', import.meta.url), {
          type: 'module',
        })

        this.worker.onmessage = (event) => {
          const data = event.data

          if (data.type === 'ready') {
            this.isReady = true
            resolve(this.worker!)
            return
          }

          if (data.type === 'layout-result') {
            const pending = this.pendingRequests.get(data.id)
            if (pending) {
              this.pendingRequests.delete(data.id)
              if (data.success) {
                pending.resolve(data.result)
              } else {
                pending.reject(new Error(data.error || 'Layout failed'))
              }
            }
          }
        }

        this.worker.onerror = (error) => {
          console.error('[ElkWorkerManager] Worker error:', error)
          reject(error instanceof Error ? error : new Error(error.message || 'Worker error'))
        }

        // Timeout for worker initialization
        setTimeout(() => {
          if (!this.isReady) {
            reject(new Error('Worker initialization timed out'))
          }
        }, 5000)
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  /**
   * Run layout in worker
   */
  async layout(graph: {
    id: string
    layoutOptions: Record<string, string>
    children: ElkNode[]
    edges: ElkExtendedEdge[]
  }): Promise<ElkNode> {
    const worker = await this.getWorker()
    const id = `layout-${++this.requestId}`

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(id, { resolve, reject })

      worker.postMessage({
        type: 'layout',
        id,
        graph,
      })

      // Timeout for layout operation
      setTimeout(() => {
        if (this.pendingRequests.has(id)) {
          this.pendingRequests.delete(id)
          reject(new Error(`Layout timed out after ${LAYOUT_TIMEOUT_MS}ms`))
        }
      }, LAYOUT_TIMEOUT_MS)
    })
  }

  /**
   * Terminate the worker
   */
  terminate() {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
      this.isReady = false
      this.pendingRequests.clear()
    }
  }
}

// Singleton worker manager
let workerManager: ElkWorkerManager | null = null

function getWorkerManager(): ElkWorkerManager {
  if (!workerManager) {
    workerManager = new ElkWorkerManager()
  }
  return workerManager
}

/**
 * Apply ELK auto-layout using a Web Worker (off main thread)
 * Falls back to main thread if worker fails to initialize
 *
 * @param state - Current graph state with nodes and edges
 * @param options - Layout configuration options
 * @returns Record mapping node IDs to their new positions
 */
export async function elkLayoutWithWorker(
  state: TGraphState,
  options: LayoutOptions = {}
): Promise<{
  positions: Record<string, { x: number; y: number; width?: number; height?: number }>
  edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }>
}> {
  const {
    algorithm = 'layered',
    direction = 'RIGHT',
    edgeRouting = 'ORTHOGONAL',
    nodeSpacing = 80,
    layerSpacing = 100,
  } = options

  // For empty graphs, return empty positions
  if (state.nodes.length === 0) {
    return { positions: {}, edgeHandles: {} }
  }

  // Check if this algorithm is safe for the number of nodes
  const maxNodes = MAX_NODES_FOR_SLOW_ALGORITHMS[algorithm]
  if (maxNodes && state.nodes.length > maxNodes) {
    throw new Error(
      `The "${algorithm}" algorithm is limited to ${maxNodes} nodes to prevent browser freezing. ` +
        `Your graph has ${state.nodes.length} nodes. Please use "layered" or "tree" for larger graphs.`
    )
  }

  // Build ELK graph structure (same as elkLayout)
  const estimateNodeSize = (n: { data?: { description?: string } }) => {
    const baseWidth = 220
    const baseHeight = 64
    const hasDescription = !!n.data?.description
    return {
      width: baseWidth,
      height: hasDescription ? Math.max(baseHeight, 100) : baseHeight,
    }
  }

  const childrenByParent = new Map<string | undefined, typeof state.nodes>()
  for (const n of state.nodes) {
    const parentId = n.parentId || undefined
    if (!childrenByParent.has(parentId)) {
      childrenByParent.set(parentId, [])
    }
    childrenByParent.get(parentId)!.push(n)
  }

  const buildElkNode = (n: (typeof state.nodes)[0]): ElkNode => {
    const size = estimateNodeSize(n)
    const children = childrenByParent.get(n.id) || []
    const isGroup = n.type === 'group' || children.length > 0
    const nodeWidth = n.data?.width
    const nodeHeight = n.data?.height

    const node: ElkNode = {
      id: n.id,
      width: isGroup ? Math.max(nodeWidth || size.width, 300) : nodeWidth || size.width,
      height: isGroup ? Math.max(nodeHeight || size.height, 200) : nodeHeight || size.height,
    }

    const hierarchicalAlgorithms = ['layered', 'tree', 'mrtree']
    if (algorithm && hierarchicalAlgorithms.includes(algorithm)) {
      node.layoutOptions = {
        [ELK_OPTIONS.PORT_CONSTRAINTS]: 'FIXED_SIDE',
      }
    }

    if (children.length > 0) {
      node.children = children.map(buildElkNode)
      node.layoutOptions = {
        ...node.layoutOptions,
        'elk.padding': '[top=60,left=24,bottom=24,right=24]',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.direction': direction || 'RIGHT',
        'elk.spacing.nodeNode': '60',
        'elk.spacing.nodeNodeBetweenLayers': '80',
      }
    }

    return node
  }

  const topLevelNodes = childrenByParent.get(undefined) || []
  const elkNodes: ElkNode[] = topLevelNodes.map(buildElkNode)

  const nodeIds = new Set(state.nodes.map((n) => n.id))
  const validEdges = state.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))

  const elkEdges: ElkExtendedEdge[] = validEdges.map((e) => ({
    id: e.id,
    sources: [e.source],
    targets: [e.target],
  }))

  const elkAlgorithmId = ELK_ALGORITHM_MAP[algorithm] || `org.eclipse.elk.${algorithm}`

  const layoutOptions: Record<string, string> = {
    [ELK_OPTIONS.ALGORITHM]: elkAlgorithmId,
    [ELK_OPTIONS.NODE_SPACING]: String(nodeSpacing),
    [ELK_OPTIONS.EDGE_ROUTING]: edgeRouting,
  }

  if (algorithm === 'layered') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions[ELK_OPTIONS.FIXED_ALIGNMENT] = 'BALANCED'
    layoutOptions['org.eclipse.elk.hierarchyHandling'] = 'INCLUDE_CHILDREN'
  } else if (algorithm === 'tree' || algorithm === 'mrtree') {
    layoutOptions[ELK_OPTIONS.DIRECTION] = direction
    layoutOptions[ELK_OPTIONS.LAYER_SPACING] = String(layerSpacing)
    layoutOptions['org.eclipse.elk.hierarchyHandling'] = 'INCLUDE_CHILDREN'
  } else if (algorithm === 'force') {
    layoutOptions[ELK_OPTIONS.FORCE_REPULSION] = '200'
  } else if (algorithm === 'radial') {
    layoutOptions[ELK_OPTIONS.RADIAL_CENTER_ON_ROOT] = 'true'
    layoutOptions[ELK_OPTIONS.RADIAL_COMPACTOR] = 'NONE'
    layoutOptions[ELK_OPTIONS.NODE_SPACING] = String(Math.max(nodeSpacing, 150))
  } else if (algorithm === 'stress') {
    layoutOptions[ELK_OPTIONS.NODE_SPACING] = String(Math.max(nodeSpacing, 100))
  }

  const graph = {
    id: 'root',
    layoutOptions,
    children: elkNodes,
    edges: elkEdges,
  }

  try {
    // Try worker first
    const manager = getWorkerManager()
    const g = await manager.layout(graph)

    // Extract positions (same logic as elkLayout)
    const pos: Record<string, { x: number; y: number; width?: number; height?: number }> = {}
    const absoluteBounds = new Map<
      string,
      { x: number; y: number; width: number; height: number }
    >()

    const extractPositions = (elkNode: ElkNode, parentX = 0, parentY = 0) => {
      const relativeX = elkNode.x ?? 0
      const relativeY = elkNode.y ?? 0
      const absX = parentX + relativeX
      const absY = parentY + relativeY

      pos[elkNode.id] = {
        x: relativeX,
        y: relativeY,
        width: elkNode.width,
        height: elkNode.height,
      }

      absoluteBounds.set(elkNode.id, {
        x: absX,
        y: absY,
        width: elkNode.width ?? 0,
        height: elkNode.height ?? 0,
      })

      if (elkNode.children) {
        for (const child of elkNode.children) {
          extractPositions(child, absX, absY)
        }
      }
    }

    g.children?.forEach((c) => extractPositions(c, 0, 0))

    // Calculate edge handles
    const edgeHandles: Record<string, { sourceHandle: string; targetHandle: string }> = {}

    if (g.edges) {
      for (const e of g.edges) {
        const sections = e.sections
        if (sections && sections.length > 0) {
          const edge = e
          const section = sections[0]

          const sourceNodeAbsolute = absoluteBounds.get(edge.sources[0])
          const targetNodeAbsolute = absoluteBounds.get(edge.targets[0])

          if (sourceNodeAbsolute && targetNodeAbsolute) {
            const startPoint = section.startPoint
            const endPoint = section.endPoint

            const getSideForPoint = (
              px: number,
              py: number,
              bounds: { x: number; y: number; width: number; height: number },
              type: 'source' | 'target'
            ) => {
              const cx = bounds.x + bounds.width / 2
              const cy = bounds.y + bounds.height / 2
              const dx = px - cx
              const dy = py - cy
              const angle = Math.atan2(dy, dx) * (180 / Math.PI)

              let side = 'right'
              if (angle > 45 && angle <= 135) side = 'bottom'
              else if (angle > 135 || angle <= -135) side = 'left'
              else if (angle > -135 && angle <= -45) side = 'top'

              return `${type}-${side}`
            }

            const sourceSide = getSideForPoint(
              startPoint.x,
              startPoint.y,
              sourceNodeAbsolute,
              'source'
            )
            const targetSide = getSideForPoint(endPoint.x, endPoint.y, targetNodeAbsolute, 'target')

            edgeHandles[edge.id] = {
              sourceHandle: sourceSide,
              targetHandle: targetSide,
            }
          }
        }
      }
    }

    return { positions: pos, edgeHandles }
  } catch (workerError) {
    console.warn('[elkLayoutWithWorker] Worker failed, falling back to main thread:', workerError)
    // Fall back to main thread layout
    return elkLayout(state, options)
  }
}
