import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  NodeChange,
  EdgeChange,
  Connection,
} from '@xyflow/react'

import { MobileControlBar } from './MobileControlBar'
import { QuickActionsFab } from './QuickActionsFab'
import { SmartEdge } from '../../edges/SmartEdge'
import { BoxNode } from '../../nodes/BoxNode'
import { GroupNode } from '../../nodes/GroupNode'

import type { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import type { AppNode, AppEdge } from '../../types/reactflow'

// Quick fix helper type since GraphDocument['configuration'] includes undefined
type NodeTypes = NonNullable<GraphDocument['configuration']>['nodeTypes']

const NODE_TYPES = { box: BoxNode, group: GroupNode }
const EDGE_TYPES = { smart: SmartEdge }

interface GraphCanvasProps {
  nodes: AppNode[]
  edges: AppEdge[]
  onNodesChange: (changes: NodeChange<AppNode>[]) => void
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void
  onConnect: (params: Connection) => void
  onNodeDragStart: (e: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onNodeDrag: (e: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onNodeDragStop: (e: React.MouseEvent, node: AppNode, nodes: AppNode[]) => void
  onPaneClick: () => void
  onNodeClick: (e: React.MouseEvent, node: AppNode) => void

  // UI State/Handlers for Overlays
  nodeTypes: NodeTypes
  handleAddNode: (type: string) => void
  handleDeleteSelection: () => void
  selectionCount: number
  rightPanelOpen: boolean
  setRightPanelOpen: (open: boolean) => void
  linkMode: boolean
  linkModeFirstNode: string | null
  handleStartLinkMode: (id: string) => void
  setLinkMode: (active: boolean) => void
  showMinimap: boolean

  // Group Mode
  groupMode: boolean
  onGroupModeChange: () => void
  groupModeSelectionCount: number
  onConfirmGroup: () => void
}

export function GraphCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragStop,
  onPaneClick,
  onNodeClick,

  nodeTypes,
  handleAddNode,
  handleDeleteSelection,
  selectionCount,
  rightPanelOpen,
  setRightPanelOpen,
  linkMode,
  linkModeFirstNode,
  handleStartLinkMode,
  setLinkMode,
  showMinimap,

  groupMode,
  onGroupModeChange,
  groupModeSelectionCount,
  onConfirmGroup,
}: GraphCanvasProps) {
  return (
    <>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeDragStart={onNodeDragStart}
        onNodeDrag={onNodeDrag}
        onNodeDragStop={onNodeDragStop}
        onPaneClick={onPaneClick}
        onNodeClick={onNodeClick}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        fitView
        deleteKeyCode={['Backspace', 'Delete']}
        zoomOnDoubleClick={false}
        elevateNodesOnSelect={true}
      >
        <Background />
        <Controls />
        {showMinimap && <MiniMap pannable zoomable />}
      </ReactFlow>

      <MobileControlBar
        nodeTypes={nodeTypes}
        onAddNode={handleAddNode}
        onDeleteSelected={handleDeleteSelection}
        selectionCount={selectionCount}
        panelMode={rightPanelOpen ? 'half' : 'hidden'}
        onPanelModeChange={(mode) => setRightPanelOpen(mode !== 'hidden')}
        linkMode={!!linkModeFirstNode}
        onConnect={() => handleStartLinkMode('')}
      />

      <div className="desktop-fab-wrapper">
        <QuickActionsFab
          key={selectionCount}
          nodeTypes={nodeTypes}
          onAddNode={handleAddNode}
          onDeleteSelected={handleDeleteSelection}
          selectionCount={selectionCount}
          onConnect={() => handleStartLinkMode('')}
          linkMode={linkMode}
          onLinkModeChange={setLinkMode}
          groupMode={groupMode}
          onGroupModeChange={onGroupModeChange}
          groupModeSelectionCount={groupModeSelectionCount}
          onConfirmGroup={onConfirmGroup}
        />
      </div>
    </>
  )
}
