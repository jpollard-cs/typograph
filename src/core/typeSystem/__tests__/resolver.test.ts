import { describe, expect, it } from 'vitest'

import { materializeTypeDefinitions, mergeTypeDefinitions } from '../materialize'
import { resolveTypePacks, type TypePackCandidate } from '../resolver'

const INTEGRITY_A = `sha256-${'A'.repeat(43)}=`
const INTEGRITY_B = `sha256-${'B'.repeat(43)}=`

function pack(version = '1.0.0', typeId = 'service') {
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
        propertiesSchema: { type: 'object' },
        appearance: {
          icon: 'server',
          style: { bgColor: '#ffffff', shape: 'rounded', ignored: 'preserved-in-pack' },
          themeStyles: {
            dark: { bgColor: '#111111', textColor: '#ffffff' },
            future: { bgColor: '#abcdef' },
          },
        },
      },
    ],
  }
}

function candidate(
  layer: TypePackCandidate['layer'],
  version = '1.0.0',
  integrity = INTEGRITY_A,
  source = `${layer}:@acme/platform`
): TypePackCandidate {
  return { pack: pack(version), integrity, source, layer }
}

describe('resolveTypePacks', () => {
  it('resolves exact artifacts and emits stable fully qualified type IDs', () => {
    const secondPack = {
      ...pack('3.0.0', 'database'),
      id: '@beta/data',
    }
    const result = resolveTypePacks(
      [
        {
          pack: secondPack,
          integrity: INTEGRITY_B,
          source: './types/data.typograph-types.json',
          layer: 'project',
        },
        candidate('project'),
      ],
      [
        { id: '@acme/platform', version: '1.0.0', integrity: INTEGRITY_A },
        { id: '@beta/data', version: '3.0.0', integrity: INTEGRITY_B },
      ]
    )

    expect(result.ok).toBe(true)
    expect(result.packs.map((item) => item.pack.id)).toEqual(['@acme/platform', '@beta/data'])
    expect(result.types.map((type) => type.id)).toEqual([
      '@acme/platform/service',
      '@beta/data/database',
    ])
    expect(result.typesById['@acme/platform/service']?.definition.label).toBe('Service')
  })

  it('uses the highest layer only when identical artifacts are repeated', () => {
    const result = resolveTypePacks(
      [candidate('user'), candidate('project')],
      [{ id: '@acme/platform' }]
    )

    expect(result.ok).toBe(true)
    expect(result.packs[0]?.layer).toBe('project')
  })

  it('honors an exact document dependency even when another layer has a newer version', () => {
    const result = resolveTypePacks(
      [candidate('user', '1.0.0'), candidate('project', '2.0.0')],
      [{ id: '@acme/platform', version: '1.0.0', integrity: INTEGRITY_A }]
    )

    expect(result.ok).toBe(true)
    expect(result.packs[0]?.pack.version).toBe('1.0.0')
    expect(result.packs[0]?.layer).toBe('user')
  })

  it.each([
    {
      name: 'missing pack',
      candidates: [],
      requirement: { id: '@acme/platform' },
      code: 'missing-pack',
    },
    {
      name: 'version mismatch',
      candidates: [candidate('project', '1.0.0')],
      requirement: { id: '@acme/platform', version: '2.0.0' },
      code: 'version-mismatch',
    },
    {
      name: 'integrity mismatch',
      candidates: [candidate('project')],
      requirement: { id: '@acme/platform', version: '1.0.0', integrity: INTEGRITY_B },
      code: 'integrity-mismatch',
    },
  ])('reports $name without substituting another artifact', ({ candidates, requirement, code }) => {
    const result = resolveTypePacks(candidates, [requirement])

    expect(result.ok).toBe(false)
    expect(result.packs).toEqual([])
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(code)
  })

  it('rejects ambiguous versions and same-version artifacts with different integrity', () => {
    const ambiguousVersion = resolveTypePacks(
      [candidate('project', '1.0.0'), candidate('project', '2.0.0')],
      [{ id: '@acme/platform' }]
    )
    const duplicateArtifact = resolveTypePacks(
      [candidate('project'), candidate('project', '1.0.0', INTEGRITY_B, 'project:other')],
      [{ id: '@acme/platform', version: '1.0.0' }]
    )

    expect(ambiguousVersion.diagnostics[0]?.code).toBe('ambiguous-version')
    expect(duplicateArtifact.diagnostics[0]?.code).toBe('duplicate-pack')
  })

  it('reports invalid artifacts and conflicting requirements deterministically', () => {
    const invalid = candidate('project')
    invalid.pack = { ...pack(), moduleUrl: 'https://example.test/renderer.js' }

    const result = resolveTypePacks(
      [invalid],
      [
        { id: '@acme/platform', version: '1.0.0' },
        { id: '@acme/platform', version: '2.0.0' },
      ]
    )

    expect(result.ok).toBe(false)
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      'conflicting-requirement',
      'invalid-candidate',
      'missing-pack',
    ])
  })
})

describe('materializeTypeDefinitions', () => {
  it('adapts resolved pack types to the current document configuration', () => {
    const resolved = resolveTypePacks(
      [candidate('project')],
      [{ id: '@acme/platform', version: '1.0.0', integrity: INTEGRITY_A }]
    )
    const materialized = materializeTypeDefinitions(resolved.types)

    expect(materialized).toEqual([
      {
        type: '@acme/platform/service',
        label: 'Service',
        traits: ['deployable'],
        propertiesSchema: { type: 'object' },
        icon: 'server',
        style: {
          bgColor: '#ffffff',
          textColor: undefined,
          borderColor: undefined,
          shape: 'rounded',
        },
        themeStyles: {
          dark: {
            bgColor: '#111111',
            textColor: '#ffffff',
            borderColor: undefined,
            shape: undefined,
          },
        },
      },
    ])
  })

  it('keeps document-local definitions authoritative over resolved packs', () => {
    const local = { type: '@acme/platform/service', label: 'Our Service' }
    const merged = mergeTypeDefinitions(
      [
        { type: '@acme/platform/service', label: 'Service' },
        { type: '@acme/platform/database', label: 'Database' },
      ],
      [local]
    )

    expect(merged).toEqual([local, { type: '@acme/platform/database', label: 'Database' }])
  })
})
