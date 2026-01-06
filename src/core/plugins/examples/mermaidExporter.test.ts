import { describe, it, expect } from 'vitest'

import { MermaidExportPlugin } from './mermaidExporter'
import { DEFAULT_CONFIG } from '../../config'

import type { TGraphDoc } from '../../graphSchema'

/**
 * Tests for the example Mermaid export plugin
 * This demonstrates how to write tests for custom plugins
 */
describe('MermaidExportPlugin (Example)', () => {
  const plugin = new MermaidExportPlugin()

  it('should have correct metadata', () => {
    expect(plugin.format).toBe('mermaid')
    expect(plugin.extension).toBe('.mmd')
    expect(plugin.menuLabel).toBeTruthy()
    expect(plugin.description).toBeTruthy()
  })

  it('should export empty diagram', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Empty Diagram',
      theme: 'light',
      snapshot: {
        nodes: [],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('flowchart TD')
    expect(result).toContain('%% Empty Diagram')
  })

  it('should export nodes with correct shapes', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Shape Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'API Service', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'database', label: 'User DB', position: { x: 200, y: 0 }, data: {} },
          { id: 'n3', type: 'queue', label: 'Message Queue', position: { x: 400, y: 0 }, data: {} },
          { id: 'n4', type: 'domain', label: 'Auth Domain', position: { x: 600, y: 0 }, data: {} },
          { id: 'n5', type: 'tool', label: 'CLI Tool', position: { x: 800, y: 0 }, data: {} },
          { id: 'n6', type: 'repo', label: 'Code Repo', position: { x: 1000, y: 0 }, data: {} },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    // Check service (rectangle)
    expect(result).toContain('n1["API Service"]')

    // Check database (cylinder)
    expect(result).toContain('n2[("User DB")]')

    // Check queue (stadium)
    expect(result).toContain('n3(["Message Queue"])')

    // Check domain (hexagon)
    expect(result).toContain('n4{{"Auth Domain"}}')

    // Check tool (asymmetric)
    expect(result).toContain('n5>"CLI Tool"]')

    // Check repo (trapezoid)
    expect(result).toContain('n6[/"Code Repo"/]')
  })

  it('should export edges with labels', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Edge Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'service', label: 'Service B', position: { x: 200, y: 0 }, data: {} },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', label: 'calls', style: { animated: true } },
        ],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1 -->|"calls"| n2')
  })

  it('should export edges without labels', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Edge Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'service', label: 'Service B', position: { x: 200, y: 0 }, data: {} },
        ],
        edges: [{ id: 'e1', source: 'n1', target: 'n2', style: { animated: true } }],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1 --> n2')
  })

  it('should export dashed edges', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Dashed Edge Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'service', label: 'Service B', position: { x: 200, y: 0 }, data: {} },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', label: 'depends on', style: { dashed: true } },
        ],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1 -.->|"depends on"| n2')
  })

  it('should sanitize labels with quotes', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Sanitization Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service "A"', position: { x: 0, y: 0 }, data: {} },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1["Service #quot;A#quot;"]')
  })

  it('should sanitize labels with newlines', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Newline Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service\nA', position: { x: 0, y: 0 }, data: {} },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1["Service A"]')
    expect(result).not.toContain('\n["')
  })

  it('should export complete diagram with nodes and edges', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Complete Diagram',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'api', type: 'service', label: 'API Gateway', position: { x: 0, y: 0 }, data: {} },
          { id: 'db', type: 'database', label: 'Database', position: { x: 200, y: 0 }, data: {} },
          { id: 'queue', type: 'queue', label: 'Queue', position: { x: 400, y: 0 }, data: {} },
        ],
        edges: [
          { id: 'e1', source: 'api', target: 'db', label: 'queries', style: { animated: true } },
          { id: 'e2', source: 'api', target: 'queue', label: 'publishes', style: { dashed: true } },
        ],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    // Check structure
    expect(result).toContain('flowchart TD')
    expect(result).toContain('%% Complete Diagram')

    // Check nodes
    expect(result).toContain('api["API Gateway"]')
    expect(result).toContain('db[("Database")]')
    expect(result).toContain('queue(["Queue"])')

    // Check edges
    expect(result).toContain('api -->|"queries"| db')
    expect(result).toContain('api -.->|"publishes"| queue')
  })

  it('should handle unknown node types with default shape', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Unknown Type Test',
      theme: 'light',
      snapshot: {
        nodes: [
          {
            id: 'n1',
            type: 'unknown_type',
            label: 'Unknown Node',
            position: { x: 0, y: 0 },
            data: {},
          },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    // Should default to rectangle
    expect(result).toContain('n1["Unknown Node"]')
  })

  it('should export groups using subgraphs', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Group Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'g1', type: 'group', label: 'My Group', position: { x: 0, y: 0 }, data: {} },
          {
            id: 'n1',
            type: 'service',
            label: 'Child Service',
            parentId: 'g1',
            position: { x: 0, y: 0 },
            data: {},
          },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('subgraph g1 ["My Group"]')
    expect(result).toContain('n1["Child Service"]')
    expect(result).toContain('end')
  })

  it('should export nested groups recursively', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Nested Group Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'g1', type: 'group', label: 'Parent Group', position: { x: 0, y: 0 }, data: {} },
          {
            id: 'g2',
            type: 'group',
            label: 'Child Group',
            parentId: 'g1',
            position: { x: 0, y: 0 },
            data: {},
          },
          {
            id: 'n1',
            type: 'service',
            label: 'Deep Node',
            parentId: 'g2',
            position: { x: 0, y: 0 },
            data: {},
          },
        ],
        edges: [],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    // Verify nesting structure indirectly through string containment
    // Note: Vitest doesn't easily verify exact order without strict equality
    expect(result).toContain('subgraph g1 ["Parent Group"]')
    expect(result).toContain('subgraph g2 ["Child Group"]')
    expect(result).toContain('n1["Deep Node"]')
    expect(result.match(/end/g)).toHaveLength(2) // Two subgraphs closed
  })

  it('should export edges with different directions', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Edge Direction Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'A', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'service', label: 'B', position: { x: 100, y: 0 }, data: {} },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', style: { arrowDirection: 'to-target' } },
          { id: 'e2', source: 'n1', target: 'n2', style: { arrowDirection: 'to-source' } },
          { id: 'e3', source: 'n1', target: 'n2', style: { arrowDirection: 'both' } },
          { id: 'e4', source: 'n1', target: 'n2', style: { arrowDirection: 'none' } },
        ],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1 --> n2') // to-target
    expect(result).toContain('n1 <-- n2') // to-source
    expect(result).toContain('n1 <--> n2') // both
    expect(result).toContain('n1 --- n2') // none
  })

  it('should export dashed edges with different directions', async () => {
    const doc: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Dashed Edge Direction Test',
      theme: 'light',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'A', position: { x: 0, y: 0 }, data: {} },
          { id: 'n2', type: 'service', label: 'B', position: { x: 100, y: 0 }, data: {} },
        ],
        edges: [
          {
            id: 'e1',
            source: 'n1',
            target: 'n2',
            style: { dashed: true, arrowDirection: 'to-target' },
          },
          {
            id: 'e2',
            source: 'n1',
            target: 'n2',
            style: { dashed: true, arrowDirection: 'to-source' },
          },
          { id: 'e3', source: 'n1', target: 'n2', style: { dashed: true, arrowDirection: 'both' } },
          { id: 'e4', source: 'n1', target: 'n2', style: { dashed: true, arrowDirection: 'none' } },
        ],
      },
      events: [],
    }

    const result = await plugin.export(doc, DEFAULT_CONFIG)

    expect(result).toContain('n1 -.-> n2') // to-target
    expect(result).toContain('n1 <-.- n2') // to-source
    expect(result).toContain('n1 <-.-> n2') // both
    expect(result).toContain('n1 -.- n2') // none
  })
})
