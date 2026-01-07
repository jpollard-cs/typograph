import { elkLayout } from './elkLayout'

import type { TGraphDoc } from './graphSchema'

export const DEFAULT_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'AI Agent Orchestration Demo',
  theme: 'light',
  snapshot: {
    nodes: [
      {
        id: 'n1',
        type: 'agent',
        label: 'AI Orchestrator',
        position: { x: 0, y: 0 },
        data: {
          expanded: false,
          description:
            'Central orchestrator that coordinates all services and manages workflow.\n\n```mermaid\nflowchart LR\n    A[Request] --> B[Route]\n    B --> C[Execute]\n    C --> D[Response]\n```',
        },
      },
      { id: 'n2', type: 'eventbus', label: 'Event Bus', position: { x: 0, y: 0 }, data: {} },
      {
        id: 'n3',
        type: 'service',
        label: 'Code Analysis',
        position: { x: 0, y: 0 },
        data: {
          expanded: false,
          description:
            'Analyzes code structure and quality.\n\n```mermaid\nflowchart TB\n    Parse --> AST\n    AST --> Analyze\n    Analyze --> Report\n```',
        },
      },
      { id: 'n4', type: 'service', label: 'Documentation', position: { x: 0, y: 0 }, data: {} },
      {
        id: 'n5',
        type: 'tool',
        label: 'GitHub API',
        position: { x: 0, y: 0 },
        data: {
          expanded: false,
          description:
            'Interface to GitHub repositories and metadata.\n\n```mermaid\nsequenceDiagram\n    Client->>API: Request\n    API->>GitHub: Fetch\n    GitHub-->>API: Data\n    API-->>Client: Response\n```',
        },
      },
      { id: 'n6', type: 'storage', label: 'Embeddings Store', position: { x: 0, y: 0 }, data: {} },
      { id: 'n7', type: 'tool', label: 'Search Engine', position: { x: 0, y: 0 }, data: {} },
      { id: 'n8', type: 'repo', label: 'Code Repository', position: { x: 0, y: 0 }, data: {} },
      { id: 'n9', type: 'queue', label: 'Task Queue', position: { x: 0, y: 0 }, data: {} },
      { id: 'n10', type: 'domain', label: 'Auth Service', position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [
      { id: 'e2-1', source: 'n2', target: 'n1', label: 'triggers', style: { animated: true } },
      { id: 'e2-3', source: 'n2', target: 'n3', style: { animated: true } },
      { id: 'e2-4', source: 'n2', target: 'n4', style: { animated: true } },
      { id: 'e1-3', source: 'n1', target: 'n3', label: 'delegates', style: { animated: true } },
      { id: 'e1-4', source: 'n1', target: 'n4', label: 'delegates', style: { animated: true } },
      { id: 'e3-5', source: 'n3', target: 'n5', label: 'queries', style: { animated: true } },
      { id: 'e1-6', source: 'n1', target: 'n6', label: 'stores', style: { animated: true } },
      { id: 'e4-7', source: 'n4', target: 'n7', label: 'searches', style: { animated: true } },
      { id: 'e5-8', source: 'n5', target: 'n8', label: 'reads', style: { animated: true } },
      { id: 'e7-9', source: 'n7', target: 'n9', label: 'enqueues', style: { animated: true } },
      {
        id: 'e1-10',
        source: 'n1',
        target: 'n10',
        label: 'authenticates',
        style: { animated: true },
      },
    ],
  },
  events: [],
  configuration: {
    nodeTypes: [
      {
        type: 'agent',
        label: 'Orchestrator',
        style: { bgColor: '#ffffff', textColor: '#000000' },
        icon: 'fa-solid fa-robot',
      },
      {
        type: 'service',
        label: 'Service',
        style: { bgColor: '#e3f2fd', textColor: '#0d47a1' },
        icon: 'fa-solid fa-server',
      },
      {
        type: 'tool',
        label: 'Tool',
        style: { bgColor: '#f3e5f5', textColor: '#4a148c' },
        icon: 'fa-solid fa-wrench',
      },
      {
        type: 'repo',
        label: 'Repository',
        style: { bgColor: '#e8f5e9', textColor: '#1b5e20' },
        icon: 'fa-brands fa-github',
      },
      {
        type: 'queue',
        label: 'Message Queue',
        style: { bgColor: '#fff3e0', textColor: '#e65100' },
        icon: 'fa-solid fa-layer-group',
      },
      {
        type: 'storage',
        label: 'Vector Store',
        style: { bgColor: '#fbe9e7', textColor: '#bf360c' },
        icon: 'fa-solid fa-database',
      },
      {
        type: 'domain',
        label: 'Domain Service',
        style: { bgColor: '#f9fbe7', textColor: '#827717' },
        icon: 'fa-solid fa-cube',
      },
      {
        type: 'eventbus',
        label: 'Event Bus',
        style: { bgColor: '#eceff1', textColor: '#263238' },
        icon: 'fa-solid fa-bolt',
      },
    ],
    appearance: {
      background: 'dots',
      defaultNodeShape: 'rounded',
      defaultEdgeType: 'default',
      mermaidTheme: 'default',
    },
    layout: {
      algorithm: 'mrtree',
      direction: 'RIGHT',
      edgeRouting: 'POLYLINE',
      nodeSpacing: 165,
      layerSpacing: 250,
    },
  },
}

// Apply auto-layout to default doc on initialization
export async function getDefaultDocWithLayout(): Promise<TGraphDoc> {
  const { positions, edgeHandles } = await elkLayout(
    DEFAULT_DOC.snapshot,
    DEFAULT_DOC.configuration?.layout
  )
  const layoutedNodes = DEFAULT_DOC.snapshot.nodes.map((node) => ({
    ...node,
    position: positions[node.id] || node.position,
  }))

  const layoutedEdges = DEFAULT_DOC.snapshot.edges.map((edge) => ({
    ...edge,
    sourceHandle: edgeHandles[edge.id]?.sourceHandle,
    targetHandle: edgeHandles[edge.id]?.targetHandle,
  }))

  return {
    ...DEFAULT_DOC,
    snapshot: {
      ...DEFAULT_DOC.snapshot,
      nodes: layoutedNodes,
      edges: layoutedEdges,
    },
  }
}
