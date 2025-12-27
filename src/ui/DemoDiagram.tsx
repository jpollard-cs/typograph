import { useEffect } from 'react'
import { ReactFlow, Background, Node, Edge, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { BoxNode } from '../nodes/BoxNode'

const NODE_TYPES = { box: BoxNode }

// Define the demo nodes representing all 8 node types
const demoNodes: Node[] = [
  // AI Orchestrator (central node)
  {
    id: '1',
    type: 'box',
    position: { x: 400, y: 50 },
    data: {
      label: 'AI Orchestrator',
      kind: 'agent',
      bgColor: '#ffffff',
      textColor: '#000000',
      availableTypes: []
    }
  },
  // Event Bus (top)
  {
    id: '2',
    type: 'box',
    position: { x: 400, y: -120 },
    data: {
      label: 'Event Bus',
      kind: 'eventbus',
      bgColor: '#eceff1',
      textColor: '#263238',
      availableTypes: []
    }
  },
  // Code Analysis Service (left)
  {
    id: '3',
    type: 'box',
    position: { x: 50, y: 50 },
    data: {
      label: 'Code Analysis',
      kind: 'service',
      bgColor: '#e3f2fd',
      textColor: '#0d47a1',
      availableTypes: []
    }
  },
  // Documentation Service (right)
  {
    id: '4',
    type: 'box',
    position: { x: 750, y: 50 },
    data: {
      label: 'Documentation',
      kind: 'service',
      bgColor: '#e3f2fd',
      textColor: '#0d47a1',
      availableTypes: []
    }
  },
  // GitHub API Tool (left bottom)
  {
    id: '5',
    type: 'box',
    position: { x: 50, y: 220 },
    data: {
      label: 'GitHub API',
      kind: 'tool',
      bgColor: '#f3e5f5',
      textColor: '#4a148c',
      availableTypes: []
    }
  },
  // Vector Store (center bottom)
  {
    id: '6',
    type: 'box',
    position: { x: 400, y: 220 },
    data: {
      label: 'Embeddings Store',
      kind: 'storage',
      bgColor: '#fbe9e7',
      textColor: '#bf360c',
      availableTypes: []
    }
  },
  // Search Tool (right bottom)
  {
    id: '7',
    type: 'box',
    position: { x: 750, y: 220 },
    data: {
      label: 'Search Engine',
      kind: 'tool',
      bgColor: '#f3e5f5',
      textColor: '#4a148c',
      availableTypes: []
    }
  },
  // Repository (left far bottom)
  {
    id: '8',
    type: 'box',
    position: { x: 50, y: 390 },
    data: {
      label: 'Code Repository',
      kind: 'repo',
      bgColor: '#e8f5e9',
      textColor: '#1b5e20',
      availableTypes: []
    }
  },
  // Message Queue (right far bottom)
  {
    id: '9',
    type: 'box',
    position: { x: 750, y: 390 },
    data: {
      label: 'Task Queue',
      kind: 'queue',
      bgColor: '#fff3e0',
      textColor: '#e65100',
      availableTypes: []
    }
  },
  // Domain Service (additional node)
  {
    id: '10',
    type: 'box',
    position: { x: 225, y: 220 },
    data: {
      label: 'Auth Service',
      kind: 'domain',
      bgColor: '#f9fbe7',
      textColor: '#827717',
      availableTypes: []
    }
  }
]

// Define the demo edges with labels and animation
const demoEdges: Edge[] = [
  // Event Bus connections
  { id: 'e2-1', source: '2', target: '1', label: 'triggers', animated: true },
  { id: 'e2-3', source: '2', target: '3', animated: true },
  { id: 'e2-4', source: '2', target: '4', animated: true },
  
  // Orchestrator to Services
  { id: 'e1-3', source: '1', target: '3', label: 'delegates', animated: true },
  { id: 'e1-4', source: '1', target: '4', label: 'delegates', animated: true },
  
  // Services to Tools
  { id: 'e3-5', source: '3', target: '5', label: 'queries', animated: true },
  { id: 'e1-6', source: '1', target: '6', label: 'stores', animated: true },
  { id: 'e4-7', source: '4', target: '7', label: 'searches', animated: true },
  
  // Tools to Resources
  { id: 'e5-8', source: '5', target: '8', label: 'reads', animated: true },
  { id: 'e7-9', source: '7', target: '9', label: 'enqueues', animated: true },
  
  // Domain Service connections
  { id: 'e1-10', source: '1', target: '10', label: 'authenticates', animated: true },
  { id: 'e10-6', source: '10', target: '6', animated: true },
  
  // Additional connections for realistic flow
  { id: 'e6-3', source: '6', target: '3', label: 'embeddings', animated: true, style: { stroke: '#94a3b8' } },
]

function DemoDiagramContent() {
  const { fitView } = useReactFlow()

  useEffect(() => {
    // Fit the diagram to view on mount
    setTimeout(() => {
      fitView({ padding: 0.2, duration: 800 })
    }, 100)
  }, [fitView])

  return (
    <ReactFlow
      nodes={demoNodes}
      edges={demoEdges}
      nodeTypes={NODE_TYPES}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnDrag={true}
      zoomOnScroll={true}
      zoomOnPinch={true}
      panOnScroll={false}
      preventScrolling={true}
      minZoom={0.5}
      maxZoom={1.5}
      fitView
      fitViewOptions={{ padding: 0.2 }}
    >
      <Background />
    </ReactFlow>
  )
}

export function DemoDiagram() {
  return (
    <ReactFlowProvider>
      <DemoDiagramContent />
    </ReactFlowProvider>
  )
}
