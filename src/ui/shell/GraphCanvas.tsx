import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  type NodeChange,
  type EdgeChange,
  type OnNodeDrag,
} from '@xyflow/react'
import { memo, useMemo } from 'react'

import { GraphSelectionCountContext } from './GraphCanvasContext'
import { getBackgroundConfig } from '../../core/themeUtils'
import { SimpleEdge } from '../../edges/SimpleEdge'
import { SmartEdge } from '../../edges/SmartEdge'
import { BoxNode } from '../../nodes/BoxNode'
import { GraphRefNode } from '../../nodes/GraphRefNode'
import { GroupNode } from '../../nodes/GroupNode'
import { SimpleNode } from '../../nodes/SimpleNode'
import { AppNode, AppEdge } from '../../types/reactflow'
import { isLargeGraph } from '../utils/graphPerformance'

const NODE_TYPES = {
  box: BoxNode,
  group: GroupNode,
  'graph-ref': GraphRefNode,
  // Map generated architecture types to BoxNode
  schema: BoxNode,
  utility: BoxNode,
}
const EDGE_TYPES = { smart: SmartEdge }
const LARGE_GRAPH_NODE_TYPES = {
  box: SimpleNode,
  group: GroupNode,
  'graph-ref': SimpleNode,
  schema: SimpleNode,
  utility: SimpleNode,
}
const LARGE_GRAPH_EDGE_TYPES = { smart: SimpleEdge }

interface GraphCanvasProps {
  nodes: AppNode[]
  edges: AppEdge[]
  onNodesChange: (changes: NodeChange<AppNode>[]) => void
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void
  onNodeDragStart: OnNodeDrag<AppNode>
  onNodeDrag: OnNodeDrag<AppNode>
  onNodeDragStop: OnNodeDrag<AppNode>
  onNodeClick: (event: React.MouseEvent, node: AppNode) => void
  showMinimap: boolean
  background: string
  preventBrowserZoom: boolean
  readOnly?: boolean
}

export const GraphCanvas = memo(function GraphCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  onNodeClick,
  showMinimap,
  background,
  preventBrowserZoom,
  readOnly = false,
}: GraphCanvasProps) {
  const largeGraph = isLargeGraph(nodes.length)
  const selectionCount = useMemo(() => {
    let count = 0
    for (const node of nodes) {
      if (node.selected) count++
    }
    for (const edge of edges) {
      if (edge.selected) count++
    }
    return count
  }, [edges, nodes])
  const renderEdges = useMemo(() => {
    if (!largeGraph || !edges.some((edge) => edge.animated !== false)) return edges
    return edges.map((edge) => (edge.animated === false ? edge : { ...edge, animated: false }))
  }, [edges, largeGraph])

  return (
    <GraphSelectionCountContext.Provider value={selectionCount}>
      <ReactFlow
        data-testid="graph-canvas"
        data-node-count={nodes.length}
        data-edge-count={renderEdges.length}
        data-render-mode={largeGraph ? 'compact' : 'full'}
        nodes={nodes}
        edges={renderEdges}
        onlyRenderVisibleElements={true}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onNodeClick={onNodeClick}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        edgesReconnectable={!readOnly}
        deleteKeyCode={readOnly ? null : ['Backspace', 'Delete']}
        nodeTypes={largeGraph ? LARGE_GRAPH_NODE_TYPES : NODE_TYPES}
        edgeTypes={largeGraph ? LARGE_GRAPH_EDGE_TYPES : EDGE_TYPES}
        defaultEdgeOptions={{
          animated: !largeGraph,
          type: 'smart',
          markerEnd: {
            type: MarkerType.ArrowClosed,
          },
        }}
        minZoom={0.1}
        maxZoom={preventBrowserZoom ? 4 : 1}
        zoomOnScroll={preventBrowserZoom}
        zoomOnPinch={preventBrowserZoom}
        zoomOnDoubleClick={preventBrowserZoom}
        preventScrolling={preventBrowserZoom}
        // Start zoomed out so user sees the graph while fitView calculates
        defaultViewport={{ x: 0, y: 0, zoom: 0.5 }}
        // Note: We don't use fitView prop here because nodes load asynchronously.
        // Instead, Shell.tsx handles fitView via useEffect after nodes are available.
        proOptions={{ hideAttribution: true }}
      >
        <Background
          {...getBackgroundConfig((background as 'none' | 'dots' | 'lines' | 'cross') || 'dots')}
        />
        <Controls showInteractive={!readOnly} />
        {showMinimap && nodes.length < 500 && <MiniMap pannable zoomable />}
      </ReactFlow>
    </GraphSelectionCountContext.Provider>
  )
})
