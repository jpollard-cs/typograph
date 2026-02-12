import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  MarkerType,
  type NodeChange,
  type EdgeChange,
} from '@xyflow/react'
import { memo } from 'react'

import { getBackgroundConfig } from '../../core/themeUtils'
import { SmartEdge } from '../../edges/SmartEdge'
import { BoxNode } from '../../nodes/BoxNode'
import { GraphRefNode } from '../../nodes/GraphRefNode'
import { GroupNode } from '../../nodes/GroupNode'
import { AppNode, AppEdge } from '../../types/reactflow'

const NODE_TYPES = {
  box: BoxNode,
  group: GroupNode,
  'graph-ref': GraphRefNode,
  // Map generated architecture types to BoxNode
  schema: BoxNode,
  utility: BoxNode,
}
const EDGE_TYPES = { smart: SmartEdge }

interface GraphCanvasProps {
  nodes: AppNode[]
  edges: AppEdge[]
  onNodesChange: (changes: NodeChange[]) => void
  onEdgesChange: (changes: EdgeChange[]) => void
  onNodeDragStart: (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onNodeDrag: (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onNodeDragStop: (event: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onNodeClick: (event: React.MouseEvent, node: AppNode) => void
  showMinimap: boolean
  background: string
  preventBrowserZoom: boolean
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
}: GraphCanvasProps) {
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onlyRenderVisibleElements={true}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onNodeDragStart={onNodeDragStart}
      onNodeDrag={onNodeDrag}
      onNodeDragStop={onNodeDragStop}
      onNodeClick={onNodeClick}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      defaultEdgeOptions={{
        animated: true,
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
      <Controls />
      {showMinimap && nodes.length < 500 && <MiniMap pannable zoomable />}
    </ReactFlow>
  )
})
