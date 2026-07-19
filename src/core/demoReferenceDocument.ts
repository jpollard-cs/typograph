import type { TGraphDoc } from './graphSchema'

export const DEMO_REFERENCE_DOC: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.1.0',
  title: 'Explore Typograph',
  theme: 'pastel',
  snapshot: {
    nodes: [
      {
        id: 'welcome',
        type: 'guide',
        label: 'Start here',
        position: { x: 0, y: 0 },
        data: {
          description: `# A map with room for the details

Typograph connects **visual structure** with the documentation that makes it useful. Select the neighboring nodes to explore a compact, editable product tour.

> The graph stays easy to scan while each node can hold a complete document.

- [x] Arrange ideas on a connected canvas
- [x] Write and preview rich Markdown
- [x] Embed diagrams and interactive charts
- [x] Keep the portable JSON wherever it belongs

:::tip Try it
Move a node, switch the layout or theme, then open a node's document preview. Every example here is ordinary Typograph data.
:::`,
        },
      },
      {
        id: 'canvas',
        type: 'canvas',
        label: 'Connected canvas',
        position: { x: 0, y: 0 },
        data: {
          description: `## See the whole shape

Pan, zoom, connect, group, filter, and automatically lay out the graph without flattening the documentation inside it.

| View control | Useful for |
| --- | --- |
| Layered and tree layouts | Flows and hierarchies |
| Force and radial layouts | Networks and clusters |
| Lineage mode | Following upstream and downstream context |
| Themes and color-vision modes | Matching the audience and environment |

On smaller screens, large bottom controls expose focused menus for adding, editing, connecting, grouping, and fitting the graph.`,
        },
      },
      {
        id: 'markdown',
        type: 'document',
        label: 'Rich Markdown',
        position: { x: 0, y: 0 },
        data: {
          description: `# Every node can explain itself

Use headings, **emphasis**, tables, task lists, links, images, block quotes, admonitions, and highlighted code. Edit and preview side by side, then open the result as a focused document.

\`\`\`typescript
type Decision = {
  owner: string
  status: 'proposed' | 'accepted'
  rationale: string
}

const decision: Decision = {
  owner: 'Platform team',
  status: 'accepted',
  rationale: 'Portable data keeps the diagram useful everywhere.',
}
\`\`\`

:::note Merge-friendly
Changes to separate Markdown paragraphs and fenced blocks can merge from a shared ancestor without adding conflict markers to the document.
:::`,
        },
      },
      {
        id: 'mermaid',
        type: 'visualization',
        label: 'Visualizations',
        position: { x: 0, y: 0 },
        data: {
          description: `# Mermaid diagrams

Mermaid previews use the same theme and can use Typograph's bundled ELK layout support for more capable automatic arrangement.

\`\`\`mermaid
flowchart LR
    Idea[Capture an idea] --> Shape[Connect the parts]
    Shape --> Explain[Add the reasoning]
    Explain --> Share[Share portable data]
    Review[Review changes] --> Explain
\`\`\`

Invalid syntax stays contained in the preview with an actionable diagnostic instead of breaking the surrounding document.`,
        },
      },
      {
        id: 'trend-chart',
        type: 'visualization',
        label: 'Track a trend',
        position: { x: 0, y: 0 },
        data: {
          description: `# Interactive line charts

Chart data remains strict, reviewable JSON. Toggle series, use arrow keys to inspect values, or expand the semantic table below the chart.

\`\`\`typograph-chart
{
  "version": "1.0",
  "type": "line",
  "title": "Release confidence",
  "description": "Confidence rises as discovery becomes validated delivery.",
  "axes": {
    "x": { "label": "Milestone" },
    "y": { "label": "Confidence percent" }
  },
  "labels": ["Discover", "Shape", "Build", "Review", "Ship"],
  "series": [
    { "id": "team", "label": "Team", "values": [38, 55, 72, 88, 96] },
    { "id": "stakeholders", "label": "Stakeholders", "values": [24, 43, 61, 82, 93] }
  ]
}
\`\`\``,
        },
      },
      {
        id: 'comparison-chart',
        type: 'visualization',
        label: 'Compare outcomes',
        position: { x: 0, y: 0 },
        data: {
          description: `# Accessible bar charts

Theme-owned colors and non-color patterns keep series distinguishable while rendering stays bounded and animation-free.

\`\`\`typograph-chart
{
  "version": "1.0",
  "type": "bar",
  "title": "Documentation coverage",
  "description": "Documented decisions before and after a focused review.",
  "axes": {
    "x": { "label": "Area" },
    "y": { "label": "Coverage percent" }
  },
  "labels": ["Architecture", "Operations", "Security", "Product"],
  "series": [
    { "id": "before", "label": "Before review", "values": [54, 38, 62, 47] },
    { "id": "after", "label": "After review", "values": [92, 81, 95, 88] }
  ]
}
\`\`\``,
        },
      },
      {
        id: 'customize',
        type: 'style',
        label: 'Your visual language',
        position: { x: 0, y: 0 },
        data: {
          description: `## Make meaning visible

Define reusable node types with labels, icons, shapes, and theme-aware colors. Then change layout and presentation without rewriting the underlying graph data.

| Reusable choice | Examples |
| --- | --- |
| Node types | Decision, person, service, task |
| Shapes | Rounded, sharp, pill, card, minimal |
| Icons | Searchable built-in icon catalog |
| Themes | Light, dark, neutral, blueprint, pastel |

Accessibility settings include reduced motion, contrast controls, and color-vision palettes that apply across the graph.`,
        },
      },
      {
        id: 'portable',
        type: 'portable',
        label: 'Portable and local',
        position: { x: 0, y: 0 },
        data: {
          description: `# Own the document

A Typograph document is JSON data, not a hosted account. Keep it locally, share it directly, or commit it beside the system and documentation it explains.

\`\`\`bash
npx typograph validate system.typograph.json
npx typograph open system.typograph.json
npx typograph merge --base base.json --ours ours.json --theirs theirs.json --check
npx typograph eject system.typograph.json --strict-portable
\`\`\`

:::info Self-contained export
\`eject\` can create one read-only HTML file with the viewer, styles, fonts, document, Mermaid, and built-in charts embedded for offline use.
:::`,
        },
      },
    ],
    edges: [
      { id: 'welcome-canvas', source: 'welcome', target: 'canvas', label: 'navigate' },
      { id: 'welcome-markdown', source: 'welcome', target: 'markdown', label: 'document' },
      { id: 'welcome-mermaid', source: 'welcome', target: 'mermaid', label: 'render' },
      { id: 'welcome-customize', source: 'welcome', target: 'customize', label: 'style' },
      { id: 'welcome-portable', source: 'welcome', target: 'portable', label: 'share' },
      { id: 'mermaid-trend', source: 'mermaid', target: 'trend-chart', label: 'trend' },
      {
        id: 'mermaid-comparison',
        source: 'mermaid',
        target: 'comparison-chart',
        label: 'compare',
      },
    ],
  },
  events: [],
  configuration: {
    quickActionTypes: ['guide', 'document', 'visualization', 'canvas'],
    nodeTypes: [
      {
        type: 'guide',
        label: 'Guide',
        style: { bgColor: '#fce7f3', textColor: '#9d174d' },
        icon: 'fa-solid fa-compass',
      },
      {
        type: 'canvas',
        label: 'Canvas',
        style: { bgColor: '#dbeafe', textColor: '#1e40af' },
        icon: 'fa-solid fa-diagram-project',
      },
      {
        type: 'document',
        label: 'Document',
        style: { bgColor: '#dcfce7', textColor: '#166534' },
        icon: 'fa-solid fa-file-lines',
      },
      {
        type: 'visualization',
        label: 'Visualization',
        style: { bgColor: '#ede9fe', textColor: '#6d28d9' },
        icon: 'fa-solid fa-chart-column',
      },
      {
        type: 'style',
        label: 'Visual language',
        style: { bgColor: '#fef3c7', textColor: '#92400e' },
        icon: 'fa-solid fa-palette',
      },
      {
        type: 'portable',
        label: 'Portable artifact',
        style: { bgColor: '#cffafe', textColor: '#155e75' },
        icon: 'fa-solid fa-box-archive',
      },
    ],
    appearance: {
      background: 'dots',
      defaultNodeShape: 'rounded',
      defaultEdgeType: 'smoothstep',
      mermaidTheme: 'default',
    },
    layout: {
      algorithm: 'radial',
      direction: 'RIGHT',
      edgeRouting: 'ORTHOGONAL',
      nodeSpacing: 150,
      layerSpacing: 170,
      autoLayoutOnGroup: true,
    },
  },
}
