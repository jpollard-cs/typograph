import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, it, expect } from 'vitest'

import { DEFAULT_CONFIG } from '../../config'
import { createDocument } from '../../document'
import { JsonExportPlugin } from '../exporters/jsonExporter'
import { JsonImportPlugin } from '../importers/jsonImporter'

import type { TGraphDoc } from '../../graphSchema'

describe('JsonImportPlugin', () => {
  it('should import valid legacy orchestrator.graph document', async () => {
    const plugin = new JsonImportPlugin()
    const jsonContent = JSON.stringify({
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Imported Diagram',
      theme: 'dark',
      snapshot: {
        nodes: [
          { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
        ],
        edges: [],
      },
      events: [],
    })

    const result = await plugin.import(jsonContent)

    expect(result.kind).toBe('orchestrator.graph')
    expect(result.title).toBe('Imported Diagram')
    expect(result.theme).toBe('dark')
    expect(result.snapshot.nodes).toHaveLength(1)
  })

  it('should handle snapshot-only legacy formats through migration', async () => {
    const plugin = new JsonImportPlugin()
    const legacyContent = JSON.stringify({
      nodes: [
        { id: 'n1', type: 'service', label: 'Service A', position: { x: 0, y: 0 }, data: {} },
      ],
      edges: [],
    })

    const result = await plugin.import(legacyContent)

    expect(result.kind).toBe('orchestrator.graph')
    expect(result.snapshot.nodes).toHaveLength(1)
  })

  it('preserves node ids and adjunct fields from typograph.document', async () => {
    const plugin = new JsonImportPlugin()
    const raw = JSON.parse(
      readFileSync(join(process.cwd(), 'examples/merge-uat/base.typograph.json'), 'utf8')
    ) as {
      kind: string
      title: string
      snapshot: { nodes: Array<{ id: string }>; edges: unknown[] }
      typeDependencies: unknown
      templates: Record<string, { nodes: Array<{ id: string }>; edges: unknown[] }>
      metadata: unknown
    }

    expect(raw.kind).toBe('typograph.document')
    const result = await plugin.import(JSON.stringify(raw))

    expect(result.kind).toBe('orchestrator.graph')
    expect(result.title).toBe(raw.title)
    expect(result.snapshot.nodes.map((node) => node.id).sort()).toEqual(
      raw.snapshot.nodes.map((node) => node.id).sort()
    )
    expect(result.snapshot.edges).toHaveLength(raw.snapshot.edges.length)
    expect(result.typeDependencies).toEqual(raw.typeDependencies)
    expect(Object.keys(result.templates ?? {})).toEqual(Object.keys(raw.templates))
    expect(result.templates?.['incident-response']?.nodes.map((node) => node.id)).toEqual(
      raw.templates['incident-response'].nodes.map((node) => node.id)
    )
    expect(result.metadata).toEqual(raw.metadata)
  })

  it('preserves adjunct fields from a freshly created typograph.document', async () => {
    const plugin = new JsonImportPlugin()
    const doc = {
      ...createDocument({ createdWith: '0.1.0', title: 'Fresh Doc' }),
      typeDependencies: [
        {
          id: '@acme/platform-types',
          version: '1.0.0',
          integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        },
      ],
      templates: {
        starter: { nodes: [], edges: [] },
      },
      metadata: { owner: 'qa' },
      snapshot: {
        nodes: [
          { id: 'keep-me', type: 'service', label: 'Keep', position: { x: 1, y: 2 }, data: {} },
        ],
        edges: [],
      },
    }

    const result = await plugin.import(JSON.stringify(doc))
    expect(result.snapshot.nodes.map((node) => node.id)).toEqual(['keep-me'])
    expect(result.typeDependencies).toEqual(doc.typeDependencies)
    expect(result.templates).toEqual(doc.templates)
    expect(result.metadata).toEqual(doc.metadata)
  })

  it('rejects invalid typograph.document instead of falling through to legacy recovery', async () => {
    const plugin = new JsonImportPlugin()
    const invalid = JSON.stringify({
      kind: 'typograph.document',
      schemaVersion: '3.0.0',
      createdWith: '0.1.0',
      snapshot: { nodes: [], edges: [] },
      configuration: {},
      extensions: {},
    })

    await expect(plugin.import(invalid)).rejects.toThrow(/Failed to import JSON/)
  })

  it('should throw error for invalid JSON', async () => {
    const plugin = new JsonImportPlugin()
    const invalidContent = 'not valid json {'

    await expect(plugin.import(invalidContent)).rejects.toThrow('Failed to import JSON')
  })

  it('should have correct metadata', () => {
    const plugin = new JsonImportPlugin()
    expect(plugin.format).toBe('json')
    expect(plugin.extensions).toEqual(['.typograph.json', '.json', '.typograph-types.json'])
    expect(plugin.menuLabel).toBe('Open Typograph Document...')
    expect(plugin.description).toMatch(/Typograph document/i)
  })
})

describe('JsonExportPlugin round-trip', () => {
  it('exports typograph.document bytes that re-import with graph and adjunct fields intact', async () => {
    const exporter = new JsonExportPlugin()
    const importer = new JsonImportPlugin()

    const source: TGraphDoc = {
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'Round Trip',
      theme: 'neutral',
      snapshot: {
        nodes: [
          { id: 'alpha', type: 'service', label: 'Alpha', position: { x: 10, y: 20 }, data: {} },
          { id: 'beta', type: 'client', label: 'Beta', position: { x: 40, y: 50 }, data: {} },
        ],
        edges: [
          {
            id: 'alpha-beta',
            source: 'alpha',
            target: 'beta',
            style: { arrowDirection: 'to-target' },
          },
        ],
      },
      events: [
        {
          id: 'evt1',
          ts: Date.now(),
          actor: 'user',
          op: 'add_node',
          payload: {
            node: {
              id: 'alpha',
              type: 'service',
              label: 'Alpha',
              position: { x: 10, y: 20 },
              data: {},
            },
          },
        },
      ],
      configuration: {},
      typeDependencies: [
        {
          id: '@acme/platform-types',
          version: '1.0.0',
          integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        },
      ],
      templates: {
        starter: {
          nodes: [
            { id: 't1', type: 'service', label: 'Template', position: { x: 0, y: 0 }, data: {} },
          ],
          edges: [],
        },
      },
      metadata: { owner: 'Commerce', revision: 2 },
    }

    const exported = await exporter.export(source, DEFAULT_CONFIG)
    const parsed = JSON.parse(exported) as { kind: string; events?: unknown }

    expect(exporter.menuLabel).toBe('Export Typograph Document')
    expect(exporter.extension).toBe('.typograph.json')
    expect(parsed.kind).toBe('typograph.document')
    expect(parsed).not.toHaveProperty('events')

    const reimported = await importer.import(exported)
    expect(reimported.kind).toBe('orchestrator.graph')
    expect(reimported.title).toBe('Round Trip')
    expect(reimported.snapshot.nodes.map((node) => node.id).sort()).toEqual(['alpha', 'beta'])
    expect(reimported.snapshot.edges.map((edge) => edge.id)).toEqual(['alpha-beta'])
    expect(reimported.typeDependencies).toEqual(source.typeDependencies)
    expect(reimported.templates?.starter?.nodes.map((node) => node.id)).toEqual(['t1'])
    expect(reimported.metadata).toEqual(source.metadata)
    expect(reimported.events).toEqual([])
  })
})
