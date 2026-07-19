import { describe, it, expect } from 'vitest'

import { parseDataChart } from '../../modules/dataChart/application/parseDataChart'
import { GraphDoc, GraphNode, DEFAULT_DOC, DEMO_REFERENCE_DOC } from '../graphSchema'

describe('graphSchema', () => {
  it('should validate a correct document', () => {
    const validDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Test Doc',
      theme: 'neutral',
      snapshot: {
        nodes: [{ id: '1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 }, data: {} }],
        edges: [],
      },
      events: [],
    }

    const result = GraphDoc.safeParse(validDoc)
    expect(result.success).toBe(true)
  })

  it('should fail on invalid kind', () => {
    const invalidDoc = {
      kind: 'wrong.kind',
      version: '1.0.0',
      snapshot: { nodes: [], edges: [] },
    }

    const result = GraphDoc.safeParse(invalidDoc)
    expect(result.success).toBe(false)
  })

  it('should validate dynamic node types', () => {
    const node = {
      id: '1',
      type: 'custom-service', // Dynamic type
      label: 'Service',
      position: { x: 0, y: 0 },
      data: {},
    }

    const result = GraphNode.safeParse(node)
    expect(result.success).toBe(true)
  })

  it('should validate node with optional data', () => {
    const node = {
      id: '1',
      type: 'box',
      label: 'Node',
      position: { x: 0, y: 0 },
      data: {
        description: 'A test node',
        tags: ['test', 'unit'],
      },
    }

    const result = GraphNode.safeParse(node)
    expect(result.success).toBe(true)
  })

  it('should validate optional per-theme node type style overrides', () => {
    const docWithThemeOverrides = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Theme Style Overrides',
      theme: 'dark',
      snapshot: { nodes: [], edges: [] },
      events: [],
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            style: { bgColor: '#ffffff', textColor: '#111111' },
            themeStyles: {
              dark: { bgColor: '#111827', textColor: '#f9fafb' },
            },
          },
        ],
      },
    }

    const result = GraphDoc.safeParse(docWithThemeOverrides)
    expect(result.success).toBe(true)
  })

  it('should preserve exact external type dependencies and bundled type metadata', () => {
    const doc = {
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'External Types',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      typeDependencies: [
        {
          id: '@acme/software-architecture',
          version: '2.1.0',
          integrity: `sha256-${'A'.repeat(43)}=`,
        },
      ],
      configuration: {
        nodeTypes: [
          {
            type: '@acme/software-architecture/service',
            label: 'Service',
            traits: ['deployable'],
            propertiesSchema: { type: 'object' },
          },
        ],
      },
    }

    const result = GraphDoc.parse(doc)
    expect(result.typeDependencies).toEqual(doc.typeDependencies)
    expect(result.configuration?.nodeTypes?.[0]?.traits).toEqual(['deployable'])
    expect(result.configuration?.nodeTypes?.[0]?.propertiesSchema).toEqual({ type: 'object' })
  })

  it('should reject duplicate or non-exact external type dependencies', () => {
    const dependency = {
      id: '@acme/software-architecture',
      version: '^2.1.0',
      integrity: `sha256-${'A'.repeat(43)}=`,
    }
    const doc = {
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'External Types',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      typeDependencies: [dependency, dependency],
    }

    expect(GraphDoc.safeParse(doc).success).toBe(false)
  })

  it('should keep the baseline default doc configuration stable', () => {
    expect(DEFAULT_DOC.configuration?.layout?.algorithm).toBe('mrtree')
    expect(DEFAULT_DOC.configuration?.layout?.direction).toBe('RIGHT')
    expect(DEFAULT_DOC.configuration?.layout?.edgeRouting).toBe('POLYLINE')
    expect(DEFAULT_DOC.configuration?.layout?.nodeSpacing).toBe(165)
    expect(DEFAULT_DOC.configuration?.layout?.layerSpacing).toBe(250)
    expect(DEFAULT_DOC.title).toBe('Untitled Diagram')
    expect(DEFAULT_DOC.snapshot.nodes).toHaveLength(0)
    expect(DEFAULT_DOC.snapshot.edges).toHaveLength(0)
  })

  it('should expose a compact product showcase separately from baseline defaults', () => {
    const descriptions = DEMO_REFERENCE_DOC.snapshot.nodes
      .map((node) => node.data.description ?? '')
      .join('\n')
    const chartSources = [...descriptions.matchAll(/```typograph-chart\n([\s\S]*?)\n```/g)].map(
      (match) => match[1] ?? ''
    )

    expect(DEMO_REFERENCE_DOC.title).toBe('Explore Typograph')
    expect(GraphDoc.safeParse(DEMO_REFERENCE_DOC).success).toBe(true)
    expect(DEMO_REFERENCE_DOC.snapshot.nodes).toHaveLength(8)
    expect(DEMO_REFERENCE_DOC.snapshot.edges).toHaveLength(7)
    expect(DEMO_REFERENCE_DOC.configuration?.layout?.algorithm).toBe('radial')
    expect(chartSources).toHaveLength(2)
    chartSources.forEach((source) => expect(parseDataChart({ source }).ok).toBe(true))
    expect(descriptions).toContain('```mermaid')
    expect(descriptions).toContain('```typescript')
  })
})
