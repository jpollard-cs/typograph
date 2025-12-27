import { ReactFlow, Background, ReactFlowProvider, Node, Edge } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { BoxNode } from '../nodes/BoxNode'
import { useEffect, useRef } from 'react'

const NODE_TYPES = { box: BoxNode }

// Demo nodes showcasing all node types in a realistic AI architecture
const demoNodes: Node[] = [
  {
    id: 'eventbus',
    type: 'box',
    position: { x: 400, y: 0 },
    data: {
      label: 'Event Bus',
      kind: 'eventbus',
      description: 'Central event distribution system',
      bgColor: '#eceff1',
      textColor: '#263238',
    },
  },
  {
    id: 'orchestrator',
    type: 'box',
    position: { x: 400, y: 140 },
    data: {
      label: 'AI Orchestrator',
      kind: 'agent',
      description: 'Main orchestration agent coordinating tools and services',
      bgColor: '#ffffff',
      textColor: '#000000',
    },
  },
  {
    id: 'api',
    type: 'box',
    position: { x: 100, y: 140 },
    data: {
      label: 'API Gateway',
      kind: 'service',
      description: 'REST API service handling external requests',
      bgColor: '#e3f2fd',
      textColor: '#0d47a1',
    },
  },
  {
    id: 'domain',
    type: 'box',
    position: { x: 700, y: 140 },
    data: {
      label: 'Domain Logic',
      kind: 'domain',
      description: 'Core business logic and rules',
      bgColor: '#f9fbe7',
      textColor: '#827717',
    },
  },
  {
    id: 'rag',
    type: 'box',
    position: { x: 300, y: 280 },
    data: {
      label: 'RAG Tool',
      kind: 'tool',
      description: 'Retrieval-augmented generation for context-aware responses',
      bgColor: '#f3e5f5',
      textColor: '#4a148c',
    },
  },
  {
    id: 'search',
    type: 'box',
    position: { x: 500, y: 280 },
    data: {
      label: 'Search Tool',
      kind: 'tool',
      description: 'Code search and analysis tool',
      bgColor: '#f3e5f5',
      textColor: '#4a148c',
    },
  },
  {
    id: 'queue',
    type: 'box',
    position: { x: 100, y: 280 },
    data: {
      label: 'Task Queue',
      kind: 'queue',
      description: 'Async task processing queue',
      bgColor: '#fff3e0',
      textColor: '#e65100',
    },
  },
  {
    id: 'vector',
    type: 'box',
    position: { x: 300, y: 420 },
    data: {
      label: 'Vector Store',
      kind: 'storage',
      description: 'Embeddings database for semantic search',
      bgColor: '#fbe9e7',
      textColor: '#bf360c',
    },
  },
  {
    id: 'repo',
    type: 'box',
    position: { x: 500, y: 420 },
    data: {
      label: 'Code Repository',
      kind: 'repo',
      description: 'Source code storage and version control',
      bgColor: '#e8f5e9',
      textColor: '#1b5e20',
    },
  },
]

// Demo edges showing data flow with various styles
const demoEdges: Edge[] = [
  // Event Bus connections - animated green
  {
    id: 'e1',
    source: 'eventbus',
    target: 'orchestrator',
    animated: true,
    style: { stroke: '#16a34a', strokeWidth: 2 },
  },
  {
    id: 'e2',
    source: 'eventbus',
    target: 'api',
    animated: true,
    style: { stroke: '#16a34a', strokeWidth: 2 },
  },
  {
    id: 'e3',
    source: 'eventbus',
    target: 'domain',
    animated: true,
    style: { stroke: '#16a34a', strokeWidth: 2 },
  },
  // API to Queue - dashed
  {
    id: 'e4',
    source: 'api',
    target: 'queue',
    animated: false,
    style: { strokeDasharray: '6 4', stroke: '#0d9488', strokeWidth: 2 },
  },
  // Orchestrator to Tools - animated blue
  {
    id: 'e5',
    source: 'orchestrator',
    target: 'rag',
    animated: true,
    style: { stroke: '#2563eb', strokeWidth: 2 },
  },
  {
    id: 'e6',
    source: 'orchestrator',
    target: 'search',
    animated: true,
    style: { stroke: '#2563eb', strokeWidth: 2 },
  },
  // Tools to Storage/Repo - solid teal
  {
    id: 'e7',
    source: 'rag',
    target: 'vector',
    animated: false,
    style: { stroke: '#0d9488', strokeWidth: 2 },
  },
  {
    id: 'e8',
    source: 'search',
    target: 'repo',
    animated: false,
    style: { stroke: '#0d9488', strokeWidth: 2 },
  },
]

function DemoDiagramInner() {
  const reactFlowWrapper = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Use a small delay to ensure the diagram is rendered before fitting
    const timer = setTimeout(() => {
      if (reactFlowWrapper.current) {
        const reactFlowInstance = (reactFlowWrapper.current as any).querySelector('.react-flow')
        if (reactFlowInstance) {
          // The fitView is handled by the fitView prop on ReactFlow
        }
      }
    }, 100)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div ref={reactFlowWrapper} style={{ width: '100%', height: '100%' }}>
      <ReactFlow
        nodes={demoNodes}
        edges={demoEdges}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag={true}
        zoomOnScroll={true}
        proOptions={{ hideAttribution: true }}
        minZoom={0.5}
        maxZoom={1.5}
      >
        <Background color="#cbd5e1" gap={16} />
      </ReactFlow>
    </div>
  )
}

export function DemoDiagram() {
  return (
    <ReactFlowProvider>
      <DemoDiagramInner />
    </ReactFlowProvider>
  )
}
