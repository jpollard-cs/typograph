import { z } from 'zod'

import { DEMO_REFERENCE_DOC } from './demoReferenceDocument'
import {
  TraitIdSchema,
  TypePackDependenciesSchema,
  TypePropertiesSchema,
} from './typeSystem/schemas'

/** Preserve additive fields at runtime without widening every inferred domain type. */
function preservingUnknown<T extends z.ZodObject>(schema: T): T {
  return schema.passthrough() as unknown as T
}

/**
 * HINT: Node type identifier - can be any string representing a domain concept
 * Examples: 'agent', 'service', 'tool', 'repo', 'queue', 'storage', 'domain', 'eventbus'
 */
export interface NodeTypeDef {
  type: string
  label: string
  icon?: string
  remoteIcon?: string
}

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
export const GraphNode = preservingUnknown(
  z.object({
    id: z.string(),
    type: NodeTypeEnum,
    label: z.string(),
    position: preservingUnknown(z.object({ x: z.number(), y: z.number() })),
    /** Parent node ID for subgraphs/grouping (optional) */
    parentId: z.string().optional(),
    data: z
      .object({
        description: z.string().optional(),
        /** Per-node preferred editor height for the description panel (px) */
        descriptionPanelHeight: z.number().optional(),
        notes: z.string().optional(),
        tags: z.array(z.string()).optional(),
        doc: preservingUnknown(
          z.object({
            markdown: z.string().optional(),
            mermaid: z.string().optional(),
          })
        ).optional(),
        /** ID of referenced graph (for graph-ref nodes) */
        graphId: z.string().optional(),
        /** Optional remote indicator icon override for this node */
        remoteIcon: z.string().optional(),
        bgColor: z.string().optional(),
        bgOpacity: z.number().optional(),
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
        childCentroid: preservingUnknown(
          z.object({
            x: z.number(),
            y: z.number(),
          })
        ).optional(),
      })
      .passthrough() // Allow additional custom fields
      .default({}),
  })
)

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

export const GraphEdge = preservingUnknown(
  z.object({
    id: z.string(),
    source: z.string(),
    target: z.string(),
    /** HINT: Source handle ID for connecting to specific side (e.g. 'source-top') */
    sourceHandle: z.string().optional(),
    /** HINT: Target handle ID for connecting to specific side (e.g. 'target-bottom') */
    targetHandle: z.string().optional(),
    label: z.string().optional(),
    style: preservingUnknown(
      z.object({
        dashed: z.boolean().optional(),
        animated: z.boolean().optional(),
        color: z.string().optional(),
        width: z.number().optional(),
        /** HINT: Edge type - controls how the connection is drawn */
        type: EdgeTypeEnum.optional(),
        /** HINT: Arrow direction - controls arrow markers on edges */
        arrowDirection: EdgeArrowDirectionEnum,
      })
    ).optional(),
    data: z.record(z.string(), z.any()).optional(),
  })
)

export const GraphState = preservingUnknown(
  z.object({
    nodes: z.array(GraphNode),
    edges: z.array(GraphEdge),
  })
)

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

export interface TGraphEvent {
  id: string
  ts: number
  actor: string
  op: z.infer<typeof EventEnum>
  payload: Record<string, unknown> | { events: TGraphEvent[] }
}

export const GraphEvent: z.ZodType<TGraphEvent> = z.lazy(() =>
  z.object({
    id: z.string(),
    ts: z.number(),
    actor: z.string().default('user'),
    op: EventEnum,
    payload: z.record(z.string(), z.any()).or(z.object({ events: z.array(GraphEvent) })),
  })
)

/**
 * HINT: Visual theme for the entire diagram
 * - 'light': Clean light background with dark text (default, best for most uses)
 * - 'dark': Dark background with light text (good for presentations, reduces eye strain)
 * - 'neutral': Balanced neutral tones (good for professional documents)
 * - 'blueprint': Engineering blueprint style (good for technical diagrams)
 * - 'pastel': Soft pastel colors (good for creative/design work)
 * - 'tron': Futuristic Tron-inspired theme with glowing effects and 3D background
 * - 'tron-music': Tron theme with audio-reactive waveforms
 */
const ThemeNameEnum = z.enum([
  'light',
  'dark',
  'neutral',
  'blueprint',
  'pastel',
  'tron',
  'tron-music',
])

export const ThemeEnum = ThemeNameEnum.default('light')

/**
 * Shared node type style schema.
 * `themeScope` is legacy and retained for backward compatibility with older docs.
 */
export const NodeTypeStyleSchema = preservingUnknown(
  z.object({
    bgColor: z.string().optional(),
    textColor: z.string().optional(),
    borderColor: z.string().optional(),
    /** HINT: Default shape for all nodes of this type */
    shape: NodeShapeEnum.optional(),
    /** HINT: Legacy field - scoped style override for one theme */
    themeScope: ThemeNameEnum.optional(),
  })
)

/**
 * Theme-specific style override values.
 * These are merged on top of the base `style`.
 */
export const ThemeNodeTypeStyleSchema = NodeTypeStyleSchema.omit({ themeScope: true })

/**
 * Optional per-theme overrides for a node type.
 * Any missing field falls back to base `style`.
 */
export const NodeTypeThemeStylesSchema = preservingUnknown(
  z
    .object({
      light: ThemeNodeTypeStyleSchema.optional(),
      dark: ThemeNodeTypeStyleSchema.optional(),
      neutral: ThemeNodeTypeStyleSchema.optional(),
      blueprint: ThemeNodeTypeStyleSchema.optional(),
      pastel: ThemeNodeTypeStyleSchema.optional(),
      tron: ThemeNodeTypeStyleSchema.optional(),
      'tron-music': ThemeNodeTypeStyleSchema.optional(),
    })
    .partial()
)

/**
 * Node type definition with base style and optional per-theme overrides.
 */
export const NodeTypeDefinitionSchema = preservingUnknown(
  z.object({
    type: z.string(),
    label: z.string(),
    /** Declarative capabilities supplied by an external type pack */
    traits: z.array(TraitIdSchema).max(64).optional(),
    /** Data-only JSON Schema for custom node properties */
    propertiesSchema: TypePropertiesSchema.optional(),
    style: NodeTypeStyleSchema.optional(),
    themeStyles: NodeTypeThemeStylesSchema.optional(),
    icon: z.string().optional(),
    remoteIcon: z.string().optional(),
  })
)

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

export const GraphConfigurationSchema = preservingUnknown(
  z.object({
    nodeTypes: z.array(NodeTypeDefinitionSchema).optional(),
    /** Type IDs shown in quick add menus (max 4) */
    quickActionTypes: z.array(z.string()).max(4).optional(),
    /** HINT: Visual preferences for diagram presentation */
    appearance: preservingUnknown(
      z.object({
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
    ).optional(),
    /** HINT: Auto-layout algorithm settings */
    layout: preservingUnknown(
      z.object({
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
    ).optional(),
    /** HINT: Graph structure constraints */
    constraints: preservingUnknown(
      z.object({
        /** HINT: If false, prevents edges that would create cycles (enforces DAG) */
        allowCycles: z.boolean().optional().default(true),
        /** HINT: Maximum nesting depth for subgraphs */
        maxNestingDepth: z.number().optional().default(5),
      })
    ).optional(),
  })
)

/**
 * Complete legacy graph document with metadata, configuration, and event history.
 */
export const GraphDoc = preservingUnknown(
  z.object({
    kind: z.literal('orchestrator.graph'),
    version: z.string().default('1.0.0'),
    title: z.string().default('Orchestrator Diagram'),
    /** HINT: Overall visual theme - affects colors, contrast, and styling */
    theme: ThemeEnum,
    snapshot: GraphState,
    events: z.array(GraphEvent).default([]),
    configuration: GraphConfigurationSchema.optional(),
    /** Exact external type-pack artifacts required to interpret this document */
    typeDependencies: TypePackDependenciesSchema.optional(),
    templates: z.record(z.string(), GraphState).optional(),
    metadata: z.record(z.string(), z.any()).optional(),
    /**
     * Portable document extensions (e.g. `@typograph/type-system` pack snapshots + overlay).
     * Loose on the runtime graph so website open → domain → export can round-trip them.
     */
    extensions: z.record(z.string(), z.any()).optional(),
  })
)

export type NodeType = z.infer<typeof NodeTypeEnum>
export type TGraphNode = z.infer<typeof GraphNode>
export type TGraphEdge = z.infer<typeof GraphEdge>
export type TGraphState = z.infer<typeof GraphState>
// TGraphEvent is defined above as interface
export type TGraphDoc = z.infer<typeof GraphDoc>
export type TTheme = z.infer<typeof ThemeEnum>
export type TNodeTypeStyle = z.infer<typeof NodeTypeStyleSchema>
export type TThemeNodeTypeStyle = z.infer<typeof ThemeNodeTypeStyleSchema>
export type TNodeTypeThemeStyles = z.infer<typeof NodeTypeThemeStylesSchema>
export type TNodeTypeDefinition = z.infer<typeof NodeTypeDefinitionSchema>
export type TGraphConfiguration = z.infer<typeof GraphConfigurationSchema>
export type TLayoutAlgorithm = z.infer<typeof LayoutAlgorithmEnum>
export type TLayoutDirection = z.infer<typeof LayoutDirectionEnum>
export type TEdgeRouting = z.infer<typeof EdgeRoutingEnum>
export type TBackgroundPattern = z.infer<typeof BackgroundPatternEnum>
export type TNodeShape = z.infer<typeof NodeShapeEnum>
export type TEdgeType = z.infer<typeof EdgeTypeEnum>
export type TMermaidTheme = z.infer<typeof MermaidThemeEnum>

export { DEMO_REFERENCE_DOC }

export const DEFAULT_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.1.0',
  title: 'Untitled Diagram',
  theme: 'light',
  snapshot: {
    nodes: [],
    edges: [],
  },
  events: [],
  configuration: {
    quickActionTypes: ['agent', 'service', 'tool', 'repo'],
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
        icon: 'fa-solid fa-microchip',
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
        icon: 'fa-brands fa-git-alt',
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

async function getDocWithAutoLayout(seedDoc: TGraphDoc): Promise<TGraphDoc> {
  const { elkLayout } = await import('./elkLayout')
  const { positions, edgeHandles } = await elkLayout(
    seedDoc.snapshot,
    seedDoc.configuration?.layout
  )
  const layoutedNodes = seedDoc.snapshot.nodes.map((node) => ({
    ...node,
    position: positions[node.id] || node.position,
  }))

  const layoutedEdges = seedDoc.snapshot.edges.map((edge) => ({
    ...edge,
    sourceHandle: edgeHandles[edge.id]?.sourceHandle,
    targetHandle: edgeHandles[edge.id]?.targetHandle,
  }))

  return {
    ...seedDoc,
    snapshot: {
      ...seedDoc.snapshot,
      nodes: layoutedNodes,
      edges: layoutedEdges,
    },
  }
}

// Baseline seed used for regular documents
export async function getDefaultDocWithLayout(): Promise<TGraphDoc> {
  return getDocWithAutoLayout(DEFAULT_DOC)
}

// Architecture seed used in explicit demo mode
export async function getDemoReferenceDocWithLayout(): Promise<TGraphDoc> {
  return getDocWithAutoLayout(DEMO_REFERENCE_DOC)
}
