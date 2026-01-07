import { z } from 'zod'

import { JsonObjectSchema, JsonValueOrUndefined } from './types/json'

/**
 * HINT: Node type identifier - can be any string representing a domain concept
 * Examples: 'agent', 'service', 'tool', 'repo', 'queue', 'storage', 'domain', 'eventbus'
 */
export const NodeTypeEnum = z.string()

/**
 * HINT: Node shape variants for visual differentiation
 * - 'rounded': Soft rounded corners (default, good for general nodes)
 * - 'sharp': Sharp rectangular corners (good for system components)
 * - 'pill': Fully rounded ends (good for states/phases)
 * - 'card': Card-like with shadow and border (good for detailed items)
 * - 'minimal': Borderless, flat style (good for labels/annotations)
 */
export const NodeShapeEnum = z
  .enum(['rounded', 'sharp', 'pill', 'card', 'minimal'])
  .default('rounded')

/**
 * HINT: Edge type for connection visualization
 * - 'default': Animated bezier curve (default, smooth flowing connections)
 * - 'straight': Direct line between nodes (good for hierarchies)
 * - 'step': Stepped orthogonal path (good for flowcharts)
 * - 'smoothstep': Smooth stepped path (good for diagrams with clear flow)
 * - 'bezier': Smooth curve (good for organic relationships)
 */
export const EdgeTypeEnum = z
  .enum(['default', 'straight', 'step', 'smoothstep', 'bezier'])
  .default('default')

/**
 * HINT: Background pattern for the diagram canvas
 * - 'dots': Dotted grid pattern (default, subtle and clean)
 * - 'lines': Line grid pattern (good for precise alignment)
 * - 'cross': Crosshatch pattern (good for engineering diagrams)
 * - 'none': Plain background (good for presentations)
 */
export const BackgroundPatternEnum = z.enum(['dots', 'lines', 'cross', 'none']).default('dots')

/**
 * Graph node with position, type, and optional styling/documentation
 */
export const GraphNode = z.object({
  id: z.string(),
  type: NodeTypeEnum,
  label: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  /** Parent node ID for subgraphs/grouping (optional) */
  parentId: z.string().optional(),
  data: z
    .object({
      description: z.string().optional(),
      notes: z.string().optional(),
      tags: z.array(z.string()).optional(),
      doc: z
        .object({
          markdown: z.string().optional(),
          mermaid: z.string().optional(),
        })
        .optional(),
      bgColor: z.string().optional(),
      textColor: z.string().optional(),
      borderColor: z.string().optional(),
      /** HINT: Node shape variant - overrides default for this node */
      shape: NodeShapeEnum.optional(),
      /** HINT: Whether the node is visually expanded to show details */
      expanded: z.boolean().optional(),
      /** Group node width in pixels (used for subflow containers) */
      width: z.number().optional(),
      /** Group node height in pixels (used for subflow containers) */
      height: z.number().optional(),
      /** Helper to restore size when expanding */
      preCollapseWidth: z.number().optional(),
      /** Helper to restore size when expanding */
      preCollapseHeight: z.number().optional(),
      /**
       * Centroid (center of mass) of child nodes, used for elastic shrink-back.
       * Calculated after drag operations complete. Only meaningful for group nodes.
       */
      childCentroid: z
        .object({
          x: z.number(),
          y: z.number(),
        })
        .optional(),
    })
    .catchall(JsonValueOrUndefined) // Allow additional custom fields (strictly typed as JSON)
    .default({}),
})

/**
 * Graph edge connecting two nodes with optional styling
 */
/**
 * HINT: Arrow direction for edge markers
 * - 'to-target': Arrow points to target node (source → target, default)
 * - 'to-source': Arrow points to source node (target → source, reversed)
 * - 'both': Arrows on both ends (bidirectional)
 * - 'none': No arrows
 */
export const EdgeArrowDirectionEnum = z.enum(['to-target', 'to-source', 'both', 'none']).optional()

export const GraphEdge = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  /** HINT: Source handle ID for connecting to specific side (e.g. 'source-top') */
  sourceHandle: z.string().optional(),
  /** HINT: Target handle ID for connecting to specific side (e.g. 'target-bottom') */
  targetHandle: z.string().optional(),
  label: z.string().optional(),
  style: z
    .object({
      dashed: z.boolean().optional(),
      animated: z.boolean().optional(),
      color: z.string().optional(),
      width: z.number().optional(),
      /** HINT: Edge type - controls how the connection is drawn */
      type: EdgeTypeEnum.optional(),
      /** HINT: Arrow direction - controls arrow markers on edges */
      arrowDirection: EdgeArrowDirectionEnum,
    })
    .optional(),
  data: JsonObjectSchema.optional(),
})

export const GraphState = z.object({
  nodes: z.array(GraphNode),
  edges: z.array(GraphEdge),
})

export const EventEnum = z.enum([
  'add_node',
  'update_node',
  'remove_node',
  'move_node',
  'add_edge',
  'update_edge',
  'remove_edge',
  'set_title',
  'set_theme',
  'bulk_update_positions',
  'transaction',
])

// Typed event payloads for each operation
const AddNodePayload = z.object({
  node: GraphNode.optional(),
  id: z.string().optional(),
  type: z.string().optional(),
  label: z.string().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  data: GraphNode.shape.data.optional(),
})

const UpdateNodePayload = z.object({
  id: z.string(),
  patch: z
    .object({
      label: z.string().optional(),
      type: z.string().optional(),
      data: GraphNode.shape.data.optional(),
      parentId: z.string().optional(),
      position: z.object({ x: z.number(), y: z.number() }).optional(),
    })
    .catchall(JsonValueOrUndefined),
})

const MoveNodePayload = z.object({
  id: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
})

const RemoveNodePayload = z.object({
  id: z.string(),
})

const AddEdgePayload = z.object({
  edge: GraphEdge.optional(),
  id: z.string().optional(),
  source: z.string().optional(),
  target: z.string().optional(),
})

const UpdateEdgePayload = z.object({
  id: z.string(),
  patch: z
    .object({
      label: z.string().optional(),
      style: GraphEdge.shape.style.optional(),
    })
    .catchall(JsonValueOrUndefined)
    .optional(),
  style: GraphEdge.shape.style.optional(),
})

const RemoveEdgePayload = z.object({
  id: z.string(),
})

const SetTitlePayload = z.object({
  title: z.string(),
})

const SetThemePayload = z.object({
  theme: z.string(),
})

const BulkUpdatePositionsPayload = z.object({
  positions: z.record(z.string(), z.object({ x: z.number(), y: z.number() })),
})

// Base fields common to all events
const EventBase = z.object({
  id: z.string(),
  ts: z.number(),
  actor: z.string().default('user'),
})

// Discriminated union events - each op paired with its payload
const AddNodeEvent = EventBase.extend({ op: z.literal('add_node'), payload: AddNodePayload })
const UpdateNodeEvent = EventBase.extend({
  op: z.literal('update_node'),
  payload: UpdateNodePayload,
})
const MoveNodeEvent = EventBase.extend({ op: z.literal('move_node'), payload: MoveNodePayload })
const RemoveNodeEvent = EventBase.extend({
  op: z.literal('remove_node'),
  payload: RemoveNodePayload,
})
const AddEdgeEvent = EventBase.extend({ op: z.literal('add_edge'), payload: AddEdgePayload })
const UpdateEdgeEvent = EventBase.extend({
  op: z.literal('update_edge'),
  payload: UpdateEdgePayload,
})
const RemoveEdgeEvent = EventBase.extend({
  op: z.literal('remove_edge'),
  payload: RemoveEdgePayload,
})
const SetTitleEvent = EventBase.extend({ op: z.literal('set_title'), payload: SetTitlePayload })
const SetThemeEvent = EventBase.extend({ op: z.literal('set_theme'), payload: SetThemePayload })
const BulkUpdatePositionsEvent = EventBase.extend({
  op: z.literal('bulk_update_positions'),
  payload: BulkUpdatePositionsPayload,
})

// Non-recursive event union (all except transaction)
const GraphEventNonRecursive = z.discriminatedUnion('op', [
  AddNodeEvent,
  UpdateNodeEvent,
  MoveNodeEvent,
  RemoveNodeEvent,
  AddEdgeEvent,
  UpdateEdgeEvent,
  RemoveEdgeEvent,
  SetTitleEvent,
  SetThemeEvent,
  BulkUpdatePositionsEvent,
])

// Export payload types for external use
export type TAddNodePayload = z.infer<typeof AddNodePayload>
export type TUpdateNodePayload = z.infer<typeof UpdateNodePayload>
export type TMoveNodePayload = z.infer<typeof MoveNodePayload>
export type TRemoveNodePayload = z.infer<typeof RemoveNodePayload>
export type TAddEdgePayload = z.infer<typeof AddEdgePayload>
export type TUpdateEdgePayload = z.infer<typeof UpdateEdgePayload>
export type TRemoveEdgePayload = z.infer<typeof RemoveEdgePayload>
export type TSetTitlePayload = z.infer<typeof SetTitlePayload>
export type TSetThemePayload = z.infer<typeof SetThemePayload>
export type TBulkUpdatePositionsPayload = z.infer<typeof BulkUpdatePositionsPayload>

// Transaction event with recursive events
interface TransactionEventType {
  id: string
  ts: number
  actor: string
  op: 'transaction'
  payload: { events: TGraphEvent[] }
}

// Full event type including transactions
export type TGraphEvent = z.infer<typeof GraphEventNonRecursive> | TransactionEventType

// Zod schema for validation (uses lazy for recursion)
export const GraphEvent: z.ZodType<TGraphEvent> = z.lazy(() =>
  z.union([
    GraphEventNonRecursive,
    EventBase.extend({
      op: z.literal('transaction'),
      payload: z.object({ events: z.array(GraphEvent) }),
    }),
  ])
)

/**
 * HINT: Visual theme for the entire diagram
 * - 'light': Clean light background with dark text (default, best for most uses)
 * - 'dark': Dark background with light text (good for presentations, reduces eye strain)
 * - 'neutral': Balanced neutral tones (good for professional documents)
 * - 'blueprint': Engineering blueprint style (good for technical diagrams)
 * - 'pastel': Soft pastel colors (good for creative/design work)
 */
export const ThemeEnum = z
  .enum(['light', 'dark', 'neutral', 'blueprint', 'pastel'])
  .default('light')

/**
 * HINT: Mermaid diagram theme options
 * - 'default': Mermaid default theme (clean, general purpose)
 * - 'dark': Dark mode theme (good for dark backgrounds)
 * - 'forest': Green forest theme (nature-inspired)
 * - 'neutral': Neutral colors (professional, accessible)
 * - 'base': Minimal base theme (clean, simple)
 */
export const MermaidThemeEnum = z
  .enum(['default', 'dark', 'forest', 'neutral', 'base'])
  .default('default')

/**
 * HINT: Auto-layout algorithm for node positioning
 * - 'layered': Hierarchical layered layout (default, good for workflows/hierarchies)
 * - 'force': Force-directed layout (good for networks/relationships)
 * - 'radial': Radial/hub-and-spoke layout (good for centralized architectures)
 * - 'tree': Tree layout (good for strict hierarchies)
 * - 'mrtree': Multi-root tree (good for forests/multiple hierarchies)
 * - 'box': Box layout (good for compact arrangements)
 * - 'stress': Stress-minimization layout (good for general graphs)
 */
export const LayoutAlgorithmEnum = z
  .enum(['layered', 'force', 'radial', 'tree', 'mrtree', 'box', 'stress'])
  .default('layered')

/**
 * HINT: Layout direction for hierarchical algorithms
 * - 'RIGHT': Left-to-right flow (default, natural reading order)
 * - 'DOWN': Top-to-bottom flow (good for org charts)
 * - 'LEFT': Right-to-left flow (good for reverse processes)
 * - 'UP': Bottom-to-top flow (good for dependency trees)
 */
export const LayoutDirectionEnum = z.enum(['RIGHT', 'DOWN', 'LEFT', 'UP']).default('RIGHT')

/**
 * HINT: Edge routing algorithm
 * - 'ORTHOGONAL': Right-angle routing (default, clean and professional)
 * - 'POLYLINE': Multi-segment straight lines (good for simple connections)
 * - 'SPLINES': Curved spline routing (good for organic diagrams)
 */
export const EdgeRoutingEnum = z.enum(['ORTHOGONAL', 'POLYLINE', 'SPLINES']).default('ORTHOGONAL')

/**
 * Configuration for a custom node type
 */
export const NodeTypeConfig = z.object({
  type: z.string(),
  label: z.string(),
  style: z
    .object({
      bgColor: z.string().optional(),
      textColor: z.string().optional(),
      borderColor: z.string().optional(),
      /** HINT: Default shape for all nodes of this type */
      shape: NodeShapeEnum.optional(),
    })
    .optional(),
  icon: z.string().optional(),
})

export type TNodeTypeConfig = z.infer<typeof NodeTypeConfig>

/**
 * Complete graph document with metadata, configuration, and event history
 */
export const GraphDoc = z.object({
  kind: z.literal('orchestrator.graph'),
  version: z.string().default('1.0.0'),
  title: z.string().default('Orchestrator Diagram'),
  /** HINT: Overall visual theme - affects colors, contrast, and styling */
  theme: ThemeEnum,
  snapshot: GraphState,
  events: z.array(GraphEvent).default([]),
  configuration: z
    .object({
      nodeTypes: z.array(NodeTypeConfig).optional(),
      /** HINT: Visual preferences for diagram presentation */
      appearance: z
        .object({
          /** HINT: Background pattern for the canvas */
          background: BackgroundPatternEnum.optional(),
          /** HINT: Default node shape if not specified per-type */
          defaultNodeShape: NodeShapeEnum.optional(),
          /** HINT: Default edge type if not specified per-edge */
          defaultEdgeType: EdgeTypeEnum.optional(),
          /** HINT: Mermaid diagram theme for embedded diagrams */
          mermaidTheme: MermaidThemeEnum.optional(),
          /** HINT: Custom Mermaid theme variables for brand-aligned diagrams */
          mermaidThemeVariables: z.record(z.string(), z.string()).optional(),
        })
        .optional(),
      /** HINT: Auto-layout algorithm settings */
      layout: z
        .object({
          /** HINT: ELK layout algorithm to use */
          algorithm: LayoutAlgorithmEnum.optional(),
          /** HINT: Flow direction for hierarchical layouts */
          direction: LayoutDirectionEnum.optional(),
          /** HINT: Edge routing style */
          edgeRouting: EdgeRoutingEnum.optional(),
          /** HINT: Spacing between nodes in pixels */
          nodeSpacing: z.number().optional(),
          /** HINT: Spacing between layers in pixels */
          layerSpacing: z.number().optional(),
          /** HINT: Automatically apply layout after creating a group */
          autoLayoutOnGroup: z.boolean().optional(),
        })
        .optional(),
      /** HINT: Graph structure constraints */
      constraints: z
        .object({
          /** HINT: If false, prevents edges that would create cycles (enforces DAG) */
          allowCycles: z.boolean().optional().default(true),
          /** HINT: If true, requires all nodes in one strongly connected component */
          requireStronglyConnected: z.boolean().optional().default(false),
          /** HINT: Maximum nesting depth for subgraphs */
          maxNestingDepth: z.number().optional().default(5),
        })
        .optional(),
    })
    .optional(),
  templates: z.record(z.string(), GraphState).optional(),
  metadata: z
    .object({
      id: z.string().optional(),
      userId: z.string().optional(),
      createdAt: z.number().optional(),
      updatedAt: z.number().optional(),
    })
    .catchall(JsonValueOrUndefined)
    .optional(),
})

export type NodeType = z.infer<typeof NodeTypeEnum>
export type TGraphNode = z.infer<typeof GraphNode>
export type TGraphEdge = z.infer<typeof GraphEdge>
export type TGraphState = z.infer<typeof GraphState>
// TGraphEvent is already exported earlier with discriminated union types
export type TGraphDoc = z.infer<typeof GraphDoc>
export type TTheme = z.infer<typeof ThemeEnum>
export type TLayoutAlgorithm = z.infer<typeof LayoutAlgorithmEnum>
export type TLayoutDirection = z.infer<typeof LayoutDirectionEnum>
export type TEdgeRouting = z.infer<typeof EdgeRoutingEnum>
export type TBackgroundPattern = z.infer<typeof BackgroundPatternEnum>
export type TNodeShape = z.infer<typeof NodeShapeEnum>
export type TEdgeType = z.infer<typeof EdgeTypeEnum>
export type TMermaidTheme = z.infer<typeof MermaidThemeEnum>
