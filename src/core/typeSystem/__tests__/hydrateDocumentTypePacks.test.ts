import { describe, expect, it } from 'vitest'

import { createDocument, toRuntimeGraphDocument } from '../../document'
import { classifyTypographOpenFiles } from '../classifyOpenFiles'
import { hydrateGraphDocTypePacks } from '../hydrateDocumentTypePacks'
import { sha256IntegrityBytes } from '../integrity'

function packJson(version = '1.0.0', typeId = 'service') {
  return {
    kind: 'typograph.type-pack',
    schemaVersion: '1.0.0',
    id: '@acme/platform',
    version,
    types: [
      {
        id: typeId,
        label: typeId === 'service' ? 'Service' : 'Database',
        traits: ['deployable'],
        appearance: {
          icon: 'server',
          style: { bgColor: '#ffffff', shape: 'rounded' },
        },
      },
    ],
  }
}

function encodeJson(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(value)}\n`)
}

describe('classifyTypographOpenFiles', () => {
  it('accepts one document plus type packs', () => {
    const result = classifyTypographOpenFiles([
      new File(['{}'], 'arch.typograph.json'),
      new File(['{}'], 'platform.typograph-types.json'),
    ])
    expect(result).toEqual({
      ok: true,
      documentFile: expect.objectContaining({ name: 'arch.typograph.json' }),
      packFiles: [expect.objectContaining({ name: 'platform.typograph-types.json' })],
    })
  })

  it('ignores .schema.json siblings when a .typograph.json is selected', () => {
    const result = classifyTypographOpenFiles([
      new File(['{}'], 'arch.typograph.json'),
      new File(['{}'], 'typograph-document.schema.json'),
      new File(['{}'], 'platform.typograph-types.json'),
    ])
    expect(result).toEqual({
      ok: true,
      documentFile: expect.objectContaining({ name: 'arch.typograph.json' }),
      packFiles: [expect.objectContaining({ name: 'platform.typograph-types.json' })],
    })
  })

  it('rejects schema-only selections', () => {
    const result = classifyTypographOpenFiles([new File(['{}'], 'typograph-document.schema.json')])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatch(/\.typograph\.json/)
    }
  })

  it('still accepts a single legacy plain .json graph', () => {
    const result = classifyTypographOpenFiles([new File(['{}'], 'legacy-diagram.json')])
    expect(result).toEqual({
      ok: true,
      documentFile: expect.objectContaining({ name: 'legacy-diagram.json' }),
      packFiles: [],
    })
  })

  it('rejects pack-only selections', () => {
    const result = classifyTypographOpenFiles([new File(['{}'], 'platform.typograph-types.json')])
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toMatch(/Type packs alone/)
    }
  })

  it('rejects multiple documents', () => {
    const result = classifyTypographOpenFiles([
      new File(['{}'], 'a.typograph.json'),
      new File(['{}'], 'b.typograph.json'),
    ])
    expect(result.ok).toBe(false)
  })
})

describe('hydrateGraphDocTypePacks', () => {
  it('merges fully qualified types from matching packs', async () => {
    const bytes = encodeJson(packJson())
    const integrity = await sha256IntegrityBytes(bytes)
    const canonical = {
      ...createDocument({ createdWith: '0.1.0', title: 'Hydrate' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [{ type: 'local', label: 'Local' }] },
    }
    const doc = toRuntimeGraphDocument(canonical)

    const result = await hydrateGraphDocTypePacks(doc, [
      { source: 'platform.typograph-types.json', bytes, json: packJson() },
    ])

    expect(result.resolution.ok).toBe(true)
    expect(result.doc.configuration?.nodeTypes?.map((entry) => entry.type)).toEqual([
      'local',
      '@acme/platform/service',
    ])
  })

  it('soft-fails when a required pack is missing', async () => {
    const integrity = await sha256IntegrityBytes(encodeJson(packJson()))
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      snapshot: { nodes: [], edges: [] },
    })

    const result = await hydrateGraphDocTypePacks(doc, [])
    expect(result.resolution.ok).toBe(false)
    expect(result.resolution.diagnostics.some((item) => item.code === 'missing-pack')).toBe(true)
    expect(result.doc.snapshot).toEqual(doc.snapshot)
  })

  it('reports integrity mismatches without dropping the document', async () => {
    const bytes = encodeJson(packJson())
    const wrongIntegrity = await sha256IntegrityBytes(encodeJson(packJson('2.0.0')))
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity: wrongIntegrity }],
      snapshot: { nodes: [], edges: [] },
    })

    const result = await hydrateGraphDocTypePacks(doc, [
      { source: 'platform.typograph-types.json', bytes, json: packJson() },
    ])

    expect(result.resolution.ok).toBe(false)
    expect(
      result.resolution.diagnostics.some(
        (item) => item.code === 'integrity-mismatch' || item.code === 'missing-pack'
      )
    ).toBe(true)
  })

  it('synthesizes requirements when importing packs into the current document', async () => {
    const bytes = encodeJson(packJson())
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [] },
    })

    const result = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )

    expect(result.resolution.ok).toBe(true)
    expect(result.doc.typeDependencies?.[0]?.id).toBe('@acme/platform')
    expect(result.doc.configuration?.nodeTypes?.[0]?.type).toBe('@acme/platform/service')
    expect(result.doc.extensions?.['@typograph/type-system']).toMatchObject({
      packs: [expect.objectContaining({ id: '@acme/platform' })],
    })
  })

  it('soft-fails unreadable pack bytes instead of rejecting the hydrate', async () => {
    const integrity = await sha256IntegrityBytes(encodeJson(packJson()))
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [{ type: 'local', label: 'Local' }] },
    })

    const result = await hydrateGraphDocTypePacks(doc, [
      {
        source: 'broken.typograph-types.json',
        bytes: new TextEncoder().encode('{not-json'),
      },
    ])

    expect(result.doc.configuration?.nodeTypes?.map((entry) => entry.type)).toEqual(['local'])
    expect(result.resolution.ok).toBe(false)
    const diagnostic = result.resolution.diagnostics.find(
      (item) => item.code === 'invalid-candidate'
    )
    expect(diagnostic).toMatchObject({
      code: 'invalid-candidate',
      source: 'broken.typograph-types.json (unreadable)',
    })
    expect(diagnostic?.packId).toBeUndefined()
  })
})
