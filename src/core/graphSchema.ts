import { z } from 'zod'

export const NodeTypeEnum = z.string()

export const GraphNode = z.object({
  id: z.string(),
  type: NodeTypeEnum,
  label: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    description: z.string().optional(),
    notes: z.string().optional(),
    tags: z.array(z.string()).optional(),
    doc: z.object({
      markdown: z.string().optional(),
      mermaid: z.string().optional(),
    }).optional(),
    bgColor: z.string().optional(),
    textColor: z.string().optional(),
  }).default({})
})

export const GraphEdge = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: z.string().optional(),
  style: z.object({
    dashed: z.boolean().optional(),
    animated: z.boolean().optional(),
    color: z.string().optional(),
    width: z.number().optional(),
  }).optional(),
  data: z.record(z.string(), z.any()).optional()
})

export const GraphState = z.object({
  nodes: z.array(GraphNode),
  edges: z.array(GraphEdge),
})

export const EventEnum = z.enum([
  'add_node', 'update_node', 'remove_node',
  'move_node', 'add_edge', 'update_edge', 'remove_edge',
  'set_title', 'set_theme', 'bulk_update_positions'
])

export const GraphEvent = z.object({
  id: z.string(),
  ts: z.number(),
  actor: z.string().default('user'),
  op: EventEnum,
  payload: z.record(z.string(), z.any())
})

export const GraphDoc = z.object({
  kind: z.literal('orchestrator.graph'),
  version: z.string().default('1.0.0'),
  title: z.string().default('Orchestrator Diagram'),
  theme: z.string().default('neutral'),
  snapshot: GraphState,
  events: z.array(GraphEvent).default([]),
  configuration: z.object({
    nodeTypes: z.array(z.object({
      type: z.string(),
      label: z.string(),
      style: z.object({
        bgColor: z.string().optional(),
        textColor: z.string().optional(),
        borderColor: z.string().optional(),
      }).optional(),
      icon: z.string().optional()
    })).optional()
  }).optional(),
  templates: z.record(z.string(), GraphState).optional(),
  metadata: z.record(z.string(), z.any()).optional()
})

export type NodeType = z.infer<typeof NodeTypeEnum>
export type TGraphNode = z.infer<typeof GraphNode>
export type TGraphEdge = z.infer<typeof GraphEdge>
export type TGraphState = z.infer<typeof GraphState>
export type TGraphEvent = z.infer<typeof GraphEvent>
export type TGraphDoc = z.infer<typeof GraphDoc>
export const DEFAULT_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'AI Agent Orchestration Demo',
  theme: 'neutral',
  snapshot: {
    nodes: [
      // AI Orchestrator (central node)
      {
        id: 'n1',
        type: 'agent',
        label: 'AI Orchestrator',
        position: { x: 400, y: 50 },
        data: {}
      },
      // Event Bus (top)
      {
        id: 'n2',
        type: 'eventbus',
        label: 'Event Bus',
        position: { x: 400, y: -120 },
        data: {}
      },
      // Code Analysis Service (left)
      {
        id: 'n3',
        type: 'service',
        label: 'Code Analysis',
        position: { x: 50, y: 50 },
        data: {}
      },
      // Documentation Service (right)
      {
        id: 'n4',
        type: 'service',
        label: 'Documentation',
        position: { x: 750, y: 50 },
        data: {}
      },
      // GitHub API Tool (left bottom)
      {
        id: 'n5',
        type: 'tool',
        label: 'GitHub API',
        position: { x: 50, y: 220 },
        data: {}
      },
      // Vector Store (center bottom)
      {
        id: 'n6',
        type: 'storage',
        label: 'Embeddings Store',
        position: { x: 400, y: 220 },
        data: {}
      },
      // Search Tool (right bottom)
      {
        id: 'n7',
        type: 'tool',
        label: 'Search Engine',
        position: { x: 750, y: 220 },
        data: {}
      },
      // Repository (left far bottom)
      {
        id: 'n8',
        type: 'repo',
        label: 'Code Repository',
        position: { x: 50, y: 390 },
        data: {}
      },
      // Message Queue (right far bottom)
      {
        id: 'n9',
        type: 'queue',
        label: 'Task Queue',
        position: { x: 750, y: 390 },
        data: {}
      },
      // Domain Service (additional node)
      {
        id: 'n10',
        type: 'domain',
        label: 'Auth Service',
        position: { x: 225, y: 220 },
        data: {}
      }
    ],
    edges: [
      // Event Bus connections
      { id: 'e2-1', source: 'n2', target: 'n1', label: 'triggers', style: { animated: true } },
      { id: 'e2-3', source: 'n2', target: 'n3', style: { animated: true } },
      { id: 'e2-4', source: 'n2', target: 'n4', style: { animated: true } },
      
      // Orchestrator to Services
      { id: 'e1-3', source: 'n1', target: 'n3', label: 'delegates', style: { animated: true } },
      { id: 'e1-4', source: 'n1', target: 'n4', label: 'delegates', style: { animated: true } },
      
      // Services to Tools
      { id: 'e3-5', source: 'n3', target: 'n5', label: 'queries', style: { animated: true } },
      { id: 'e1-6', source: 'n1', target: 'n6', label: 'stores', style: { animated: true } },
      { id: 'e4-7', source: 'n4', target: 'n7', label: 'searches', style: { animated: true } },
      
      // Tools to Resources
      { id: 'e5-8', source: 'n5', target: 'n8', label: 'reads', style: { animated: true } },
      { id: 'e7-9', source: 'n7', target: 'n9', label: 'enqueues', style: { animated: true } },
      
      // Domain Service connections
      { id: 'e1-10', source: 'n1', target: 'n10', label: 'authenticates', style: { animated: true } },
      { id: 'e10-6', source: 'n10', target: 'n6', style: { animated: true } },
      
      // Additional connections for realistic flow
      { id: 'e6-3', source: 'n6', target: 'n3', label: 'embeddings', style: { animated: true, color: '#94a3b8' } }
    ]
  },
  events: [],
  configuration: {
    nodeTypes: [
      { type: 'agent', label: 'Orchestrator', style: { bgColor: '#ffffff', textColor: '#000000' }, icon: '🔹' },
      { type: 'service', label: 'Service', style: { bgColor: '#e3f2fd', textColor: '#0d47a1' }, icon: '🧩' },
      { type: 'tool', label: 'Tool', style: { bgColor: '#f3e5f5', textColor: '#4a148c' }, icon: '🛠️' },
      { type: 'repo', label: 'Repository', style: { bgColor: '#e8f5e9', textColor: '#1b5e20' }, icon: '📦' },
      { type: 'queue', label: 'Message Queue', style: { bgColor: '#fff3e0', textColor: '#e65100' }, icon: '📬' },
      { type: 'storage', label: 'Vector Store', style: { bgColor: '#fbe9e7', textColor: '#bf360c' }, icon: '💾' },
      { type: 'domain', label: 'Domain Service', style: { bgColor: '#f9fbe7', textColor: '#827717' }, icon: '🏷️' },
      { type: 'eventbus', label: 'Event Bus', style: { bgColor: '#eceff1', textColor: '#263238' }, icon: '⚡' },
    ]
  }
}
