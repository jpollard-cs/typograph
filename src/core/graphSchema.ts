import { z } from 'zod'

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

export const DEMO_REFERENCE_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.1.0',
  title: 'Typograph Architecture',
  theme: 'light',
  snapshot: {
    nodes: [
      // ========== UI LAYER ==========
      {
        id: 'app',
        type: 'component',
        label: 'App',
        position: { x: 0, y: 0 },
        data: { description: 'Root React component. Initializes providers and routes.' },
      },
      {
        id: 'shell',
        type: 'component',
        label: 'Shell',
        position: { x: 0, y: 0 },
        data: {
          description: `Main layout orchestrator that coordinates all major UI components.

## Responsibilities
- **Layout Management**: Orchestrates GraphCanvas, RightPanel, TopMenu
- **Mode Handling**: Link mode, Group mode, Lineage mode
- **Keyboard Shortcuts**: Global hotkeys via useKeyboardShortcuts
- **Modal Coordination**: NodeDetails, ManageTypes modals

\`\`\`mermaid
flowchart TB
    Shell --> TopMenu
    Shell --> GraphCanvas
    Shell --> RightPanel
    Shell --> Modals[Modal Layer]
    Shell --> FAB[QuickActionsFab]
\`\`\``,
        },
      },
      {
        id: 'top_menu',
        type: 'component',
        label: 'TopMenu',
        position: { x: 0, y: 0 },
        data: {
          description: `Primary command surface for File, Edit, View, History, and Insert actions.

:::info UX rule
TopMenu keeps destructive actions discoverable but never one-click destructive.
:::

## High-frequency flows
1. Import or replace a graph document
2. Export via plugin targets (JSON, Mermaid, HTML)
3. Toggle editor modes and visual debugging aids
4. Open type/theme management tools

\`\`\`mermaid
flowchart LR
    User[User Intent] --> Menu[TopMenu]
    Menu --> Handlers[Menu Handlers]
    Handlers --> Hook[useGraphDocument]
    Handlers --> Prefs[UserPreferencesService]
\`\`\``,
        },
      },
      {
        id: 'right_panel',
        type: 'component',
        label: 'RightPanel',
        position: { x: 0, y: 0 },
        data: {
          description: `Collapsible editing surface for document-level and node-level workflows.

## Modes
| Mode | Primary Goal |
|------|--------------|
| Document | Manage title, node types, topology stats |
| Node | Edit id/type/label/description/styles |
| Edge | Edit label/style/lineage context |

:::tip Power use
Preview mode can lock into full-screen split editing on desktop for deep docs work.
:::

\`\`\`mermaid
flowchart TB
    Selection[Canvas Selection] --> Panel[RightPanel]
    Panel --> NodeTab[Node Editing]
    Panel --> EdgeTab[Edge Editing]
    Panel --> DocTab[Document Controls]
\`\`\``,
        },
      },
      {
        id: 'node_editor',
        type: 'component',
        label: 'NodeEditor',
        position: { x: 0, y: 0 },
        data: {
          description: `Form-driven editor for mutable node metadata.

## Editable fields
- Label and description markdown
- Semantic type selection
- Type-level and per-node color overrides
- Remote reference metadata presentation

:::warning Validation
Node IDs are immutable once created to preserve edge integrity and undo semantics.
:::`,
        },
      },
      {
        id: 'description_editor',
        type: 'component',
        label: 'DescriptionEditor',
        position: { x: 0, y: 0 },
        data: {
          description: `Markdown workspace with synchronized editor and preview panes.

:::note Supported content
- GitHub-style markdown tables and fenced code blocks
- Mermaid flowchart and sequence diagrams
- Docusaurus-style admonitions (\`:::tip\`, \`:::warning\`, etc.)
- Inline images and gifs
:::

Markdown links are rendered with theme-aware styles. Try [Mermaid docs](https://mermaid.js.org/intro/) for syntax references.

![minions yay](https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExeXE4bTBoY3pzZWp5c2pob3ltY2kydzAzNTVuZm5iZmk0YzgxMXI2eCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/11sBLVxNs7v6WA/giphy.gif)`,
        },
      },
      {
        id: 'graph_canvas',
        type: 'component',
        label: 'GraphCanvas',
        position: { x: 0, y: 0 },
        data: {
          description: `React Flow host surface for rendering, interaction, and layout state.

## Responsibilities
- Node and edge rendering with custom themes
- Selection, pan/zoom, and keyboard affordances
- Group containment interactions
- Minimap and control overlay behavior

\`\`\`mermaid
sequenceDiagram
    participant User
    participant Canvas as GraphCanvas
    participant Sync as useGraphSync
    participant RF as ReactFlow
    User->>Canvas: drag/select/connect
    Canvas->>Sync: emit interaction intent
    Sync->>RF: apply node/edge updates
    RF-->>Canvas: re-render graph state
\`\`\``,
        },
      },
      {
        id: 'box_node',
        type: 'component',
        label: 'BoxNode',
        position: { x: 0, y: 0 },
        data: {
          description: 'Custom node component with handles, expand/collapse, and Mermaid diagrams.',
        },
      },
      {
        id: 'group_node',
        type: 'component',
        label: 'GroupNode',
        position: { x: 0, y: 0 },
        data: { description: 'Container node for grouping related nodes with elastic bounds.' },
      },
      {
        id: 'mermaid_diagram',
        type: 'component',
        label: 'MermaidDiagram',
        position: { x: 0, y: 0 },
        data: {
          description: `Renders Mermaid code blocks with theme-synchronized variables.

:::caution Render safety
Invalid Mermaid syntax should fail closed with a readable error block, not break the node.
:::

## Supported diagrams
- \`flowchart\`
- \`sequenceDiagram\`

\`\`\`mermaid
flowchart LR
    Markdown[Markdown Source] --> Parse[Mermaid Parser]
    Parse --> Theming[Theme Variables]
    Theming --> SVG[Rendered SVG]
\`\`\``,
        },
      },
      {
        id: 'quick_actions',
        type: 'component',
        label: 'QuickActionsFab',
        position: { x: 0, y: 0 },
        data: { description: 'Floating action button for quick node creation and linking.' },
      },
      {
        id: 'control_panel',
        type: 'component',
        label: 'ControlPanel',
        position: { x: 0, y: 0 },
        data: { description: 'Bottom controls for zoom, fit view, and layout options.' },
      },
      {
        id: 'node_details_modal',
        type: 'component',
        label: 'NodeDetailsModal',
        position: { x: 0, y: 0 },
        data: { description: 'Full-screen modal for viewing node details and Mermaid diagrams.' },
      },
      {
        id: 'manage_types_modal',
        type: 'component',
        label: 'ManageTypesModal',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Modal for adding, editing, and deleting custom node types with per-theme style overrides.',
        },
      },

      // ========== HOOKS LAYER ==========
      {
        id: 'use_graph_document',
        type: 'hook',
        label: 'useGraphDocument',
        position: { x: 0, y: 0 },
        data: {
          description: `The primary hook for graph state management.

## API Surface
| Method | Description |
|--------|-------------|
| \`addNode\` | Create new node with auto-positioning |
| \`updateNode\` | Modify node properties |
| \`removeNode\` | Delete node and orphaned edges |
| \`addEdge\` | Connect two nodes |
| \`undo/redo\` | History navigation |
| \`replaceDocument\` | Replace active doc with imported content |
| \`purgeAndReset\` | Recreate the current doc from seed data |

\`\`\`mermaid
sequenceDiagram
    participant UI as Shell
    participant Hook as useGraphDocument
    participant Service as CollaborativeDiagramService
    participant Repo as YjsGraphRepository
    
    UI->>Hook: addNode(props)
    Hook->>Service: addNode(props)
    Service->>Repo: saveNode(dto)
    Repo-->>Service: change event
    Service-->>Hook: updated doc
    Hook-->>UI: re-render
\`\`\``,
        },
      },
      {
        id: 'use_graph_sync',
        type: 'hook',
        label: 'useGraphSync',
        position: { x: 0, y: 0 },
        data: {
          description: `Bridges domain model with React Flow's internal state.

## Key Mappings
- \`DomainNode\` → \`RFNode\` (with positions, dimensions, selection)
- \`DomainEdge\` → \`RFEdge\` (with markers, animation, styling)

## Responsibilities
- Selection state preservation during re-renders
- Parent-child ordering for React Flow
- Lineage visibility filtering
- Z-index management for drag/select

\`\`\`mermaid
flowchart LR
    Domain[Domain Model] --> Sync[useGraphSync]
    Sync --> RF[React Flow State]
    RF --> Canvas[Visual Rendering]
\`\`\``,
        },
      },
      {
        id: 'use_keyboard_shortcuts',
        type: 'hook',
        label: 'useKeyboardShortcuts',
        position: { x: 0, y: 0 },
        data: {
          description: 'Registers global keyboard shortcuts (Ctrl+Z, Delete, Escape, etc.).',
        },
      },
      {
        id: 'use_node_drag',
        type: 'hook',
        label: 'useNodeDrag',
        position: { x: 0, y: 0 },
        data: { description: 'Handles node dragging with group containment and elastic bounds.' },
      },
      {
        id: 'use_elastic_bounds',
        type: 'hook',
        label: 'useElasticGroupBounds',
        position: { x: 0, y: 0 },
        data: {
          description: 'Calculates elastic shrink-back behavior for group nodes after drag.',
        },
      },
      {
        id: 'use_lineage',
        type: 'hook',
        label: 'useLineageMode',
        position: { x: 0, y: 0 },
        data: {
          description: 'Manages lineage visualization mode for upstream/downstream highlighting.',
        },
      },
      {
        id: 'use_user_preferences',
        type: 'hook',
        label: 'useUserPreferences',
        position: { x: 0, y: 0 },
        data: {
          description:
            'React hook facade over UserPreferencesService using useSyncExternalStore semantics.',
        },
      },

      // ========== DOMAIN LAYER ==========
      {
        id: 'diagram_service',
        type: 'service',
        label: 'CollaborativeDiagramService',
        position: { x: 0, y: 0 },
        data: {
          description: `Application service coordinating graph mutations with CRDT persistence.

## Architecture Pattern
Coordinates **domain model mutations** with **repository-backed CRDT sync**:
- **Writes**: validate DTOs, persist via \`IGraphStateRepository\`
- **Reads**: expose projected domain state to UI hooks
- **Sync**: react to repository change events (local + remote)
- **Undo/Redo**: delegate to repository UndoManager when connected

\`\`\`mermaid
flowchart LR
    UI[UI Action] --> Hook[useGraphDocument]
    Hook --> Service[CollaborativeDiagramService]
    Service --> Repo[IGraphStateRepository]
    Repo --> CRDT[Yjs Doc]
    CRDT --> Storage[(IndexedDB)]
    CRDT --> Sync[Remote Peers]
\`\`\`

## Event Types
- \`NodeAdded\`, \`NodeUpdated\`, \`NodeRemoved\`
- \`EdgeAdded\`, \`EdgeRemoved\`
- \`NodesGrouped\`, \`NodeUngrouped\``,
        },
      },
      {
        id: 'graph_document',
        type: 'module',
        label: 'GraphDocument',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Domain aggregate root. Supports legacy event mode and repository-backed collaborative mode.',
        },
      },
      {
        id: 'graph_state_repo',
        type: 'schema',
        label: 'IGraphStateRepository',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Domain interface for CRDT repositories (saveNode, saveEdge, metadata, undo/redo, subscriptions).',
        },
      },
      {
        id: 'graph_mapper',
        type: 'module',
        label: 'GraphDocumentMapper',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Maps between GraphDocument domain entities and serializable GraphDoc/DTO payloads.',
        },
      },
      {
        id: 'document_registry',
        type: 'service',
        label: 'DocumentRegistryService',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Maintains the local list of documents (id/title/lastModified) separately from graph CRDT payloads.',
        },
      },
      {
        id: 'preferences_service',
        type: 'service',
        label: 'UserPreferencesService',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Centralized user preference storage and subscription model (theme mode, minimap, preview split side).',
        },
      },
      {
        id: 'plugin_registry',
        type: 'service',
        label: 'PluginRegistry',
        position: { x: 0, y: 0 },
        data: {
          description: `Runtime registry for export/import, node-action, codegen, and theme plugins.

## Design goals
- Deterministic plugin registration order
- Explicit capability discovery (no hidden globals)
- Safe fallback when optional plugin packs are missing

\`\`\`mermaid
flowchart LR
    Boot[App Boot] --> Registry[PluginRegistry]
    Registry --> ThemePack[Theme Plugins]
    Registry --> IO[Import/Export Plugins]
    Registry --> Actions[Node Action Plugins]
    Registry --> UI[TopMenu + Shell Consumers]
\`\`\``,
        },
      },
      {
        id: 'builtin_theme_plugins',
        type: 'module',
        label: 'BuiltInThemePlugins',
        position: { x: 0, y: 0 },
        data: {
          description:
            'Default theme plugin pack (light, dark, neutral, blueprint, pastel, tron, tron-music).',
        },
      },
      {
        id: 'graph_schema',
        type: 'schema',
        label: 'GraphSchema',
        position: { x: 0, y: 0 },
        data: {
          description: 'Zod schemas for GraphDoc, GraphNode, GraphEdge, and configuration types.',
        },
      },
      {
        id: 'lineage_utils',
        type: 'module',
        label: 'lineageUtils',
        position: { x: 0, y: 0 },
        data: {
          description: 'Graph traversal utilities for computing upstream/downstream node sets.',
        },
      },
      {
        id: 'theme_utils',
        type: 'module',
        label: 'themeUtils',
        position: { x: 0, y: 0 },
        data: { description: 'Theme resolution and Mermaid theme variable computation.' },
      },
      {
        id: 'elk_layout',
        type: 'module',
        label: 'elkLayout',
        position: { x: 0, y: 0 },
        data: {
          description: `ELK.js wrapper for automatic graph layout algorithms.

## Supported Algorithms
| Algorithm | Use Case |
|-----------|----------|
| \`layered\` | Hierarchical DAGs (dependency graphs) |
| \`mrtree\` | Multi-root trees (org charts) |
| \`force\` | Organic clusters (social networks) |
| \`radial\` | Centered networks (impact analysis) |

\`\`\`mermaid
flowchart TD
    Input[Graph Nodes/Edges] --> ELK[ELK.js Engine]
    ELK --> Positions[Computed Positions]
    Positions --> RF[React Flow Update]
\`\`\``,
        },
      },

      // ========== INFRASTRUCTURE LAYER ==========
      {
        id: 'yjs_repo',
        type: 'repository',
        label: 'YjsGraphRepository',
        position: { x: 0, y: 0 },
        data: {
          description: `CRDT-backed repository for local-first persistence and collaborative sync.

:::danger Consistency boundary
Repository operations must preserve deterministic shape for node/edge projections consumed by UI hooks.
:::

## Core capabilities
- Map node/edge DTOs into Yjs maps
- Publish change events for local and remote updates
- Support undo/redo via Yjs UndoManager
- Hydrate from IndexedDB when offline

\`\`\`mermaid
sequenceDiagram
    participant Service as CollaborativeDiagramService
    participant Repo as YjsGraphRepository
    participant Doc as Yjs Doc
    participant Store as IndexedDB
    Service->>Repo: saveNode(dto)
    Repo->>Doc: upsert map entry
    Doc-->>Repo: update event
    Repo->>Store: persist update
    Repo-->>Service: onChange(snapshot)
\`\`\``,
        },
      },
      {
        id: 'indexed_db',
        type: 'storage',
        label: 'IndexedDB',
        position: { x: 0, y: 0 },
        data: { description: 'Browser-local storage for offline-first persistence.' },
      },

      // ========== EXTERNAL LIBRARIES ==========
      {
        id: 'react_flow',
        type: 'library',
        label: 'React Flow',
        position: { x: 0, y: 0 },
        data: {
          description: 'Core graph visualization library with pan, zoom, and node/edge rendering.',
        },
      },
      {
        id: 'yjs',
        type: 'library',
        label: 'Yjs',
        position: { x: 0, y: 0 },
        data: { description: 'CRDT engine for conflict-free real-time collaboration.' },
      },
      {
        id: 'elkjs',
        type: 'library',
        label: 'ELK.js',
        position: { x: 0, y: 0 },
        data: { description: 'Eclipse Layout Kernel for automatic graph layout algorithms.' },
      },
      {
        id: 'mermaid',
        type: 'library',
        label: 'Mermaid.js',
        position: { x: 0, y: 0 },
        data: { description: 'Diagram rendering from text-based definitions.' },
      },
      {
        id: 'zod',
        type: 'library',
        label: 'Zod',
        position: { x: 0, y: 0 },
        data: { description: 'TypeScript-first schema validation library.' },
      },
    ],
    edges: [
      // UI composition
      { id: 'e1', source: 'app', target: 'shell', label: 'renders' },
      { id: 'e2', source: 'shell', target: 'top_menu', label: 'contains' },
      { id: 'e3', source: 'shell', target: 'right_panel', label: 'contains' },
      { id: 'e4', source: 'shell', target: 'graph_canvas', label: 'contains' },
      { id: 'e5', source: 'shell', target: 'quick_actions', label: 'contains' },
      { id: 'e6', source: 'shell', target: 'control_panel', label: 'contains' },
      { id: 'e7', source: 'right_panel', target: 'node_editor', label: 'renders' },
      { id: 'e8', source: 'node_editor', target: 'description_editor', label: 'uses' },
      { id: 'e9', source: 'graph_canvas', target: 'box_node', label: 'renders' },
      { id: 'e10', source: 'graph_canvas', target: 'group_node', label: 'renders' },
      { id: 'e11', source: 'box_node', target: 'mermaid_diagram', label: 'embeds' },
      { id: 'e12', source: 'shell', target: 'node_details_modal', label: 'opens' },
      { id: 'e13', source: 'shell', target: 'manage_types_modal', label: 'opens' },

      // Hook usage
      {
        id: 'e14',
        source: 'shell',
        target: 'use_graph_document',
        label: 'uses',
        style: { animated: true },
      },
      {
        id: 'e15',
        source: 'shell',
        target: 'use_graph_sync',
        label: 'uses',
        style: { animated: true },
      },
      { id: 'e16', source: 'shell', target: 'use_keyboard_shortcuts', label: 'uses' },
      { id: 'e17', source: 'graph_canvas', target: 'use_node_drag', label: 'uses' },
      { id: 'e18', source: 'use_node_drag', target: 'use_elastic_bounds', label: 'calls' },
      { id: 'e19', source: 'shell', target: 'use_lineage', label: 'uses' },

      // Hook to service
      {
        id: 'e20',
        source: 'use_graph_document',
        target: 'diagram_service',
        label: 'delegates to',
        style: { animated: true, width: 2 },
      },
      {
        id: 'e21',
        source: 'use_graph_sync',
        target: 'react_flow',
        label: 'syncs with',
        style: { dashed: true },
      },

      // Domain layer
      { id: 'e22', source: 'diagram_service', target: 'graph_document', label: 'mutates' },
      {
        id: 'e23',
        source: 'diagram_service',
        target: 'graph_state_repo',
        label: 'persists via',
        style: { animated: true },
      },
      { id: 'e24', source: 'diagram_service', target: 'elk_layout', label: 'computes layout' },
      { id: 'e25', source: 'use_lineage', target: 'lineage_utils', label: 'uses' },
      {
        id: 'e26',
        source: 'shell',
        target: 'theme_utils',
        label: 'resolves theme',
        style: { dashed: true },
      },
      { id: 'e27', source: 'use_graph_document', target: 'graph_mapper', label: 'maps with' },
      {
        id: 'e28',
        source: 'use_graph_document',
        target: 'document_registry',
        label: 'syncs metadata',
        style: { dashed: true },
      },
      { id: 'e29', source: 'shell', target: 'use_user_preferences', label: 'uses' },
      {
        id: 'e30',
        source: 'use_user_preferences',
        target: 'preferences_service',
        label: 'subscribes to',
      },
      { id: 'e31', source: 'shell', target: 'plugin_registry', label: 'queries plugins' },
      { id: 'e32', source: 'plugin_registry', target: 'builtin_theme_plugins', label: 'registers' },
      { id: 'e33', source: 'shell', target: 'document_registry', label: 'opens docs' },
      {
        id: 'e34',
        source: 'graph_document',
        target: 'graph_schema',
        label: 'validates with',
      },
      {
        id: 'e35',
        source: 'diagram_service',
        target: 'graph_mapper',
        label: 'serializes with',
      },

      // Infrastructure
      {
        id: 'e36',
        source: 'graph_state_repo',
        target: 'yjs_repo',
        label: 'implemented by',
        style: { dashed: true },
      },
      { id: 'e37', source: 'yjs_repo', target: 'yjs', label: 'wraps' },
      { id: 'e38', source: 'yjs_repo', target: 'indexed_db', label: 'persists to' },
      { id: 'e39', source: 'yjs_repo', target: 'graph_schema', label: 'validates dto' },

      // External library usage
      { id: 'e40', source: 'graph_canvas', target: 'react_flow', label: 'built on' },
      { id: 'e41', source: 'elk_layout', target: 'elkjs', label: 'wraps' },
      { id: 'e42', source: 'mermaid_diagram', target: 'mermaid', label: 'uses' },
      { id: 'e43', source: 'graph_schema', target: 'zod', label: 'built with' },
    ],
  },
  events: [],
  configuration: {
    quickActionTypes: ['component', 'hook', 'service', 'module'],
    nodeTypes: [
      {
        type: 'component',
        label: 'Component',
        style: { bgColor: '#dbeafe', textColor: '#1e40af' },
        icon: 'fa-brands fa-react',
      },
      {
        type: 'hook',
        label: 'Hook',
        style: { bgColor: '#dcfce7', textColor: '#166534' },
        icon: 'fa-solid fa-code',
      },
      {
        type: 'service',
        label: 'Service',
        style: { bgColor: '#f3e8ff', textColor: '#7c3aed' },
        icon: 'fa-solid fa-gears',
      },
      {
        type: 'module',
        label: 'Module',
        style: { bgColor: '#fef3c7', textColor: '#b45309' },
        icon: 'fa-solid fa-cube',
      },
      {
        type: 'schema',
        label: 'Schema',
        style: { bgColor: '#fef9c3', textColor: '#a16207' },
        icon: 'fa-solid fa-file-contract',
      },
      {
        type: 'repository',
        label: 'Repository',
        style: { bgColor: '#ffedd5', textColor: '#c2410c' },
        icon: 'fa-solid fa-database',
      },
      {
        type: 'storage',
        label: 'Storage',
        style: { bgColor: '#fee2e2', textColor: '#b91c1c' },
        icon: 'fa-solid fa-hard-drive',
      },
      {
        type: 'library',
        label: 'Library',
        style: { bgColor: '#f1f5f9', textColor: '#475569' },
        icon: 'fa-solid fa-book',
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
      nodeSpacing: 200,
      layerSpacing: 250,
      autoLayoutOnGroup: true,
    },
  },
}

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
