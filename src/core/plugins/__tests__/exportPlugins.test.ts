import { describe, it, expect } from 'vitest'

import { DEFAULT_CONFIG } from '../../config'
import { HtmlExportPlugin } from '../exporters/htmlExporter'
import { JsonExportPlugin } from '../exporters/jsonExporter'
import { SnapshotExportPlugin } from '../exporters/snapshotExporter'

import type { TGraphDoc } from '../../graphSchema'

const mockDoc: TGraphDoc = {
  kind: 'orchestrator.graph',
  version: '1.0.0',
  title: 'Test Diagram',
  theme: 'light',
  snapshot: {
    nodes: [],
    edges: [],
  },
  events: [
    {
      id: 'evt1',
      ts: Date.now(),
      actor: 'user',
      op: 'add_node',
      payload: {
        node: { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
      },
    },
  ],
}

describe('JsonExportPlugin', () => {
  it('should export a canonical typograph.document', async () => {
    const plugin = new JsonExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    expect(result).toBeTypeOf('string')
    const parsed = JSON.parse(result)
    expect(parsed.kind).toBe('typograph.document')
    expect(parsed.title).toBe('Test Diagram')
    expect(parsed.createdWith).toBe('0.1.0')
    expect(parsed).not.toHaveProperty('events')
  })

  it('should have correct metadata', () => {
    const plugin = new JsonExportPlugin()
    expect(plugin.format).toBe('json')
    expect(plugin.extension).toBe('.typograph.json')
    expect(plugin.menuLabel).toBe('Export Typograph Document')
    expect(plugin.description).toBeTruthy()
  })
})

describe('SnapshotExportPlugin', () => {
  it('should export document without events', async () => {
    const plugin = new SnapshotExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    expect(result).toBeTypeOf('string')
    const parsed = JSON.parse(result)
    expect(parsed.kind).toBe('orchestrator.graph')
    expect(parsed.title).toBe('Test Diagram')
    expect(parsed.events).toHaveLength(0)
  })

  it('should preserve snapshot state', async () => {
    const plugin = new SnapshotExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    const parsed = JSON.parse(result)
    expect(parsed.snapshot.nodes).toHaveLength(1)
    expect(parsed.snapshot.nodes[0].id).toBe('n1')
  })

  it('should have correct metadata', () => {
    const plugin = new SnapshotExportPlugin()
    expect(plugin.format).toBe('snapshot')
    expect(plugin.extension).toBe('.snapshot.json')
    expect(plugin.menuLabel).toBeTruthy()
    expect(plugin.description).toBeTruthy()
  })
})

describe('HtmlExportPlugin', () => {
  it('should export document as HTML', async () => {
    const plugin = new HtmlExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    expect(result).toBeTypeOf('string')
    expect(result).toMatch(/<!doctype html>/i)
    expect(result).toContain('<html')
    expect(result).toContain('Test Diagram')
  })

  it('should embed document data in HTML', async () => {
    const plugin = new HtmlExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    expect(result).toContain('orchestrator.graph')
    expect(result).toContain('Service A')
  })

  it('should replace __EMBEDDED_DIAGRAM__ placeholder with actual data', async () => {
    const plugin = new HtmlExportPlugin()
    const result = await plugin.export(mockDoc, DEFAULT_CONFIG)

    // Should NOT contain the placeholder anymore
    expect(result).not.toMatch(/__EMBEDDED_DIAGRAM__\s*:\s*null/)

    // Should contain the actual serialized document
    const serializedDoc = JSON.stringify(mockDoc)
    expect(result).toContain(serializedDoc)
  })

  it('should have correct metadata', () => {
    const plugin = new HtmlExportPlugin()
    expect(plugin.format).toBe('html')
    expect(plugin.extension).toBe('.html')
    expect(plugin.menuLabel).toBeTruthy()
    expect(plugin.description).toBeTruthy()
  })
})
