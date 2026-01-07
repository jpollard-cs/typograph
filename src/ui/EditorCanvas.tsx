import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type OnNodesChange,
  type OnEdgesChange,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react'

import { AppNode, AppEdge } from '../types/reactflow'

interface EditorCanvasProps {
  nodes: AppNode[]
  edges: AppEdge[]
  onNodesChange: OnNodesChange
  onEdgesChange: OnEdgesChange
  nodeTypes: NodeTypes
  edgeTypes?: EdgeTypes
}

export function EditorCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  nodeTypes,
  edgeTypes,
}: EditorCanvasProps) {
  return (
    <div style={{ width: '100%', height: '100%' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  )
}
