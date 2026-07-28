import { describe, expect, it } from 'vitest'

import {
  TYPE_SYSTEM_EXTENSION_ID,
  TypeSystemExtensionSchema,
  emptyTypeSystemExtension,
  exportOverlayJson,
  hydrateGraphDocTypePacks,
  readTypeSystemExtension,
  reconcileTypeSystemExtension,
  removeEmbeddedPack,
  setTypeAppearanceOverride,
  setTypeDisabled,
  writeTypeSystemExtension,
  TypePackSchema,
} from '..'
import { GraphDocumentMapper } from '../../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { DEFAULT_CONFIG } from '../../config'
import {
  createDocument,
  exportGraphDocAsTypographDocument,
  loadGraphDocFromJson,
  toRuntimeGraphDocument,
} from '../../document'
import { DEFAULT_DOC } from '../../graphSchema'
import { JsonExportPlugin } from '../../plugins/exporters/jsonExporter'
import { sha256IntegrityBytes } from '../integrity'

function packJson(version = '1.0.0', typeId = 'service') {
  return TypePackSchema.parse({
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
  })
}

function encodeJson(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(value)}\n`)
}

describe('TypeSystemExtensionSchema', () => {
  it('parses schemaVersion 1.1 packs + overlay and keeps optional hosted hooks', () => {
    const parsed = TypeSystemExtensionSchema.parse({
      schemaVersion: '1.1.0',
      bundled: true,
      dependencies: [],
      packs: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
          pack: packJson(),
          modifiability: 'locked',
          source: { kind: 'hosted', label: 'registry' },
        },
      ],
      overlay: {
        disabledTypeIds: ['@acme/platform/service'],
        typeOverrides: {
          '@acme/platform/service': { label: 'Svc', icon: 'fa-solid fa-server' },
        },
      },
      futureField: { kept: true },
    })

    expect(parsed.packs).toHaveLength(1)
    expect(parsed.overlay.disabledTypeIds).toEqual(['@acme/platform/service'])
    expect(parsed.futureField).toEqual({ kept: true })
    expect(parsed.packs[0]?.modifiability).toBe('locked')
  })

  it('accepts CLI bundled 1.0.0 payloads without packs', () => {
    const parsed = TypeSystemExtensionSchema.parse({
      schemaVersion: '1.0.0',
      bundled: true,
      dependencies: [
        {
          id: '@acme/platform',
          version: '1.0.0',
          integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        },
      ],
    })
    expect(parsed.packs).toEqual([])
    expect(parsed.overlay).toEqual({ disabledTypeIds: [], typeOverrides: {} })
    expect(parsed.bundled).toBe(true)
  })
})

describe('hydrateGraphDocTypePacks embedding', () => {
  it('embeds pack snapshots and rematerializes effective nodeTypes', async () => {
    const bytes = encodeJson(packJson())
    const integrity = await sha256IntegrityBytes(bytes)
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [{ type: 'local', label: 'Local' }] },
    })

    const result = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )

    const extension = readTypeSystemExtension(result.doc.extensions)
    expect(extension?.packs[0]?.pack).toEqual(packJson())
    expect(extension?.packs[0]?.integrity).toBe(integrity)
    expect(result.doc.typeDependencies?.[0]?.id).toBe('@acme/platform')
    expect(result.doc.configuration?.nodeTypes?.map((entry) => entry.type)).toEqual([
      'local',
      '@acme/platform/service',
    ])
  })

  it('keeps pack snapshot immutable after overlay edits', async () => {
    const bytes = encodeJson(packJson())
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [] },
    })
    const hydrated = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )
    const before = structuredClone(readTypeSystemExtension(hydrated.doc.extensions)?.packs[0]?.pack)

    const overridden = setTypeAppearanceOverride(hydrated.doc, '@acme/platform/service', {
      label: 'Custom Service',
      icon: 'fa-solid fa-cloud',
    })
    const after = readTypeSystemExtension(overridden.extensions)?.packs[0]?.pack
    expect(after).toEqual(before)

    const effective = overridden.configuration?.nodeTypes?.find(
      (entry) => entry.type === '@acme/platform/service'
    )
    expect(effective?.label).toBe('Custom Service')
    expect(effective?.icon).toBe('fa-solid fa-cloud')
  })

  it('disables types via overlay without mutating the pack', async () => {
    const bytes = encodeJson(packJson())
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [] },
    })
    const hydrated = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )
    const disabled = setTypeDisabled(hydrated.doc, '@acme/platform/service', true)
    expect(
      disabled.configuration?.nodeTypes?.some((entry) => entry.type === '@acme/platform/service')
    ).toBe(false)
    expect(readTypeSystemExtension(disabled.extensions)?.overlay.disabledTypeIds).toContain(
      '@acme/platform/service'
    )
    expect(readTypeSystemExtension(disabled.extensions)?.packs[0]?.pack.types).toHaveLength(1)
  })

  it('removes pack deps, snapshot, and overlay entries', async () => {
    const bytes = encodeJson(packJson())
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [{ type: 'local', label: 'Local' }] },
    })
    const hydrated = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )
    const withOverlay = setTypeDisabled(hydrated.doc, '@acme/platform/service', true)
    const removed = removeEmbeddedPack(withOverlay, '@acme/platform')

    expect(removed.typeDependencies ?? []).toEqual([])
    expect(readTypeSystemExtension(removed.extensions)?.packs).toEqual([])
    expect(readTypeSystemExtension(removed.extensions)?.overlay.disabledTypeIds).toEqual([])
    expect(removed.configuration?.nodeTypes?.map((entry) => entry.type)).toEqual(['local'])
  })

  it('exports overlay JSON for a selected pack', async () => {
    const bytes = encodeJson(packJson())
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      snapshot: { nodes: [], edges: [] },
      configuration: { nodeTypes: [] },
    })
    const hydrated = await hydrateGraphDocTypePacks(
      doc,
      [{ source: 'platform.typograph-types.json', bytes, json: packJson() }],
      { synthesizeRequirementsFromPacks: true }
    )
    const edited = setTypeAppearanceOverride(
      setTypeDisabled(hydrated.doc, '@acme/platform/service', true),
      '@acme/platform/service',
      { label: 'Svc' }
    )
    const exported = exportOverlayJson(edited, '@acme/platform')
    expect(exported.kind).toBe('typograph.type-system-overlay')
    expect(exported.packId).toBe('@acme/platform')
    expect(exported.overlay.disabledTypeIds).toEqual(['@acme/platform/service'])
    expect(exported.overlay.typeOverrides['@acme/platform/service']?.label).toBe('Svc')
  })

  it('reconciles flattened FQ nodeTypes into overlay overrides', async () => {
    const bytes = encodeJson(packJson())
    const integrity = await sha256IntegrityBytes(bytes)
    const pack = packJson()
    const doc = toRuntimeGraphDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      snapshot: { nodes: [], edges: [] },
      configuration: {
        nodeTypes: [
          {
            type: '@acme/platform/service',
            label: 'Renamed Service',
            icon: 'fa-solid fa-database',
            style: { bgColor: '#ff0000' },
          },
        ],
      },
      extensions: writeTypeSystemExtension(
        {},
        emptyTypeSystemExtension({
          packs: [
            {
              id: '@acme/platform',
              version: '1.0.0',
              integrity,
              pack,
            },
          ],
        })
      ),
    })

    const reconciled = reconcileTypeSystemExtension(doc)
    const extension = readTypeSystemExtension(reconciled.extensions)
    expect(extension?.overlay.typeOverrides['@acme/platform/service']).toMatchObject({
      label: 'Renamed Service',
      icon: 'fa-solid fa-database',
      style: { bgColor: '#ff0000' },
    })
    expect(extension?.packs[0]?.pack).toEqual(pack)
  })
})

describe('extensions round-trip', () => {
  it('preserves @typograph/type-system through open → export', async () => {
    const bytes = encodeJson(packJson())
    const integrity = await sha256IntegrityBytes(bytes)
    const canonical = {
      ...createDocument({ createdWith: '0.1.0', title: 'Round trip' }),
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      extensions: writeTypeSystemExtension(
        {},
        emptyTypeSystemExtension({
          packs: [
            {
              id: '@acme/platform',
              version: '1.0.0',
              integrity,
              pack: packJson(),
            },
          ],
          overlay: {
            disabledTypeIds: [],
            typeOverrides: {
              '@acme/platform/service': { label: 'Svc' },
            },
          },
        })
      ),
    }

    const runtime = loadGraphDocFromJson(canonical)
    expect(runtime.extensions?.[TYPE_SYSTEM_EXTENSION_ID]).toBeTruthy()

    const overridden = setTypeDisabled(runtime, '@acme/platform/service', true)
    const exported = JSON.parse(
      exportGraphDocAsTypographDocument(overridden, { createdWith: '0.2.0' })
    )
    expect(exported.extensions[TYPE_SYSTEM_EXTENSION_ID].packs[0].pack.id).toBe('@acme/platform')
    expect(exported.extensions[TYPE_SYSTEM_EXTENSION_ID].overlay.disabledTypeIds).toContain(
      '@acme/platform/service'
    )
    expect(exported.extensions[TYPE_SYSTEM_EXTENSION_ID].overlay.typeOverrides).toMatchObject({
      '@acme/platform/service': { label: 'Svc' },
    })

    const reopened = loadGraphDocFromJson(exported)
    expect(readTypeSystemExtension(reopened.extensions)?.packs).toHaveLength(1)
  })

  it('exports runtime graphs from GraphDocumentMapper with packs + overlay', async () => {
    const bytes = encodeJson(packJson())
    const integrity = await sha256IntegrityBytes(bytes)
    const runtime = {
      ...DEFAULT_DOC,
      title: 'Mapper export',
      typeDependencies: [{ id: '@acme/platform', version: '1.0.0', integrity }],
      extensions: writeTypeSystemExtension(
        {},
        emptyTypeSystemExtension({
          packs: [
            {
              id: '@acme/platform',
              version: '1.0.0',
              integrity,
              pack: packJson(),
              modifiability: 'open' as const,
              source: { kind: 'file' as const, label: 'platform.typograph-types.json' },
            },
          ],
          overlay: {
            disabledTypeIds: [],
            typeOverrides: {
              '@acme/platform/service': { label: 'Platform Service', icon: 'fa-solid fa-server' },
            },
          },
        })
      ),
      metadata: { id: 'current' },
    }

    const dto = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(runtime))
    expect(dto.metadata).not.toHaveProperty('userId')

    const plugin = new JsonExportPlugin()
    const serialized = await plugin.export(dto, DEFAULT_CONFIG)
    const exported = JSON.parse(serialized)

    expect(exported.kind).toBe('typograph.document')
    expect(exported.extensions[TYPE_SYSTEM_EXTENSION_ID].packs).toHaveLength(1)
    expect(exported.extensions[TYPE_SYSTEM_EXTENSION_ID].overlay.typeOverrides).toMatchObject({
      '@acme/platform/service': { label: 'Platform Service' },
    })
    expect(exported.metadata).toEqual({ id: 'current' })

    // Default docs without packs also export after the mapper path.
    const defaultDto = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(DEFAULT_DOC))
    await expect(plugin.export(defaultDto, DEFAULT_CONFIG)).resolves.toContain('typograph.document')
  })
})
