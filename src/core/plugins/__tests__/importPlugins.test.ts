import { describe, it, expect } from 'vitest'
import { JsonImportPlugin } from '../importers/jsonImporter'

describe('JsonImportPlugin', () => {
  it('should import valid JSON document', async () => {
    const plugin = new JsonImportPlugin()
    const jsonContent = JSON.stringify({
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Imported Diagram',
      theme: 'dark',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} }
        ],
        edges: []
      },
      events: []
    })

    const result = await plugin.import(jsonContent)
    
    expect(result.kind).toBe('orchestrator.graph')
    expect(result.title).toBe('Imported Diagram')
    expect(result.theme).toBe('dark')
    expect(result.snapshot.nodes).toHaveLength(1)
  })

  it('should handle legacy formats through migration', async () => {
    const plugin = new JsonImportPlugin()
    const legacyContent = JSON.stringify({
      nodes: [
        { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} }
      ],
      edges: []
    })

    const result = await plugin.import(legacyContent)
    
    expect(result.kind).toBe('orchestrator.graph')
    expect(result.snapshot.nodes).toHaveLength(1)
  })

  it('should throw error for invalid JSON', async () => {
    const plugin = new JsonImportPlugin()
    const invalidContent = 'not valid json {'

    await expect(plugin.import(invalidContent)).rejects.toThrow('Failed to import JSON')
  })

  it('should have correct metadata', () => {
    const plugin = new JsonImportPlugin()
    expect(plugin.format).toBe('json')
    expect(plugin.extensions).toContain('.json')
    expect(plugin.menuLabel).toBeTruthy()
    expect(plugin.description).toBeTruthy()
  })
})
