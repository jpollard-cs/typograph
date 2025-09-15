import { z } from 'zod'

export const NodeTypeEnum = z.enum(['agent','service','tool','repo','queue','storage','domain','eventbus'])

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
    }).optional()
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
  }).optional(),
  data: z.record(z.any()).optional()
})

export const GraphState = z.object({
  nodes: z.array(GraphNode),
  edges: z.array(GraphEdge),
})

export const EventEnum = z.enum([
  'add_node','update_node','remove_node',
  'move_node','add_edge','remove_edge',
  'set_title','set_theme','bulk_update_positions'
])

export const GraphEvent = z.object({
  id: z.string(),
  ts: z.number(),
  actor: z.string().default('user'),
  op: EventEnum,
  payload: z.record(z.any())
})

export const GraphDoc = z.object({
  kind: z.literal('orchestrator.graph'),
  version: z.string().default('1.0.0'),
  title: z.string().default('Orchestrator Diagram'),
  theme: z.string().default('neutral'),
  snapshot: GraphState,
  events: z.array(GraphEvent).default([]),
  templates: z.record(GraphState).optional(),
  metadata: z.record(z.any()).optional()
})

export type NodeType = z.infer<typeof NodeTypeEnum>
export type TGraphNode = z.infer<typeof GraphNode>
export type TGraphEdge = z.infer<typeof GraphEdge>
export type TGraphState = z.infer<typeof GraphState>
export type TGraphEvent = z.infer<typeof GraphEvent>
export type TGraphDoc = z.infer<typeof GraphDoc>
