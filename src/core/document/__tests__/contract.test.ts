import {
  DocumentContractError,
  assertRuntimeCompatibility,
  createDocument,
  exportGraphDocAsTypographDocument,
  inspectDocument,
  loadGraphDocFromJson,
  mergeRuntimeGraphDocument,
  migrateDocument,
  parseCanonicalDocument,
  serializeDocument,
  toRuntimeGraphDocument,
} from '../contract'

describe('canonical document contract', () => {
  it('creates deterministic source-control JSON', () => {
    const document = createDocument({ createdWith: '0.1.0', title: 'Architecture' })
    const first = serializeDocument({
      ...document,
      metadata: { zebra: true, alpha: { z: 2, a: 1 }, Zulu: 3 },
    })
    const second = serializeDocument(JSON.parse(first))

    expect(second).toBe(first)
    expect(first.endsWith('\n')).toBe(true)
    expect(first.indexOf('"Zulu"')).toBeLessThan(first.indexOf('"alpha"'))
    expect(first.indexOf('"alpha"')).toBeLessThan(first.indexOf('"zebra"'))
  })

  it('preserves additive fields throughout the supported schema major', () => {
    const raw = {
      ...createDocument({ createdWith: '0.1.0' }),
      schemaVersion: '2.3.0',
      futureDocumentField: { enabled: true },
      snapshot: {
        nodes: [
          {
            id: 'future-node',
            type: 'service',
            label: 'Future node',
            position: { x: 10, y: 20 },
            data: {},
            futureNodeField: 'retained',
          },
        ],
        edges: [],
        futureSnapshotField: 42,
      },
    }

    const roundTripped = JSON.parse(serializeDocument(parseCanonicalDocument(raw)))
    expect(roundTripped.futureDocumentField).toEqual({ enabled: true })
    expect(roundTripped.snapshot.futureSnapshotField).toBe(42)
    expect(roundTripped.snapshot.nodes[0].futureNodeField).toBe('retained')
  })

  it('merges runtime edits without losing unknown canonical fields', () => {
    const source = parseCanonicalDocument({
      ...createDocument({ createdWith: '0.1.0' }),
      futureTopLevel: { enabled: true },
      snapshot: {
        nodes: [
          {
            id: 'node-1',
            type: 'box',
            label: 'Before',
            position: { x: 0, y: 0, futurePositionField: 'kept' },
            data: { futureData: { nested: 'kept' } },
            futureNodeField: 42,
          },
        ],
        edges: [],
        futureSnapshotField: 'kept',
      },
    })
    const runtime = toRuntimeGraphDocument(source)
    runtime.snapshot.nodes[0] = {
      ...runtime.snapshot.nodes[0],
      label: 'After',
      data: { description: 'Edited' },
    }

    const merged = mergeRuntimeGraphDocument(source, runtime) as typeof source & {
      futureTopLevel: { enabled: boolean }
    }
    const node = merged.snapshot.nodes[0] as (typeof merged.snapshot.nodes)[number] & {
      futureNodeField: number
      position: { x: number; y: number; futurePositionField: string }
    }

    expect(merged.futureTopLevel).toEqual({ enabled: true })
    expect((merged.snapshot as Record<string, unknown>).futureSnapshotField).toBe('kept')
    expect(node.futureNodeField).toBe(42)
    expect(node.position.futurePositionField).toBe('kept')
    expect(node.label).toBe('After')
    expect(node.data).toMatchObject({ futureData: { nested: 'kept' }, description: 'Edited' })
  })

  it('rejects unsupported schema majors instead of repairing the document', () => {
    const raw = { ...createDocument({ createdWith: '0.1.0' }), schemaVersion: '3.0.0' }
    expect(() => parseCanonicalDocument(raw)).toThrow(/Unsupported document schema major/)
  })

  it('does not downgrade a supported future minor when no target is requested', () => {
    const document = {
      ...createDocument({ createdWith: '0.1.0' }),
      schemaVersion: '2.1.0',
      futureField: true,
    }
    const result = migrateDocument(document, { createdWith: '0.1.0' })
    expect(result).toMatchObject({ changed: false, from: '2.1.0', to: '2.1.0' })
    expect((result.document as Record<string, unknown>).futureField).toBe(true)
  })

  it('refuses to silently discard legacy event history', () => {
    const legacy = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Legacy',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [{ id: 'event-1', ts: 1, actor: 'user', op: 'set_title', payload: {} }],
    }

    expect(() => migrateDocument(legacy, { createdWith: '0.1.0' })).toThrow(DocumentContractError)
    expect(() => migrateDocument(legacy, { createdWith: '0.1.0' })).toThrow(/--discard-history/)
  })

  it('migrates legacy data explicitly while retaining unknown fields', () => {
    const legacy = {
      kind: 'orchestrator.graph',
      version: '1.2.0',
      title: 'Legacy',
      theme: 'neutral',
      snapshot: {
        nodes: [],
        edges: [
          {
            id: 'edge-1',
            source: 'a',
            target: 'b',
            style: { arrowDirection: 'forward' },
          },
        ],
      },
      events: [],
      vendorField: { keep: 'me' },
    }

    const result = migrateDocument(legacy, { createdWith: '0.1.0' })
    expect(result.changed).toBe(true)
    expect(result.document.kind).toBe('typograph.document')
    expect(result.document.snapshot.edges[0].style?.arrowDirection).toBe('to-target')
    expect(result.document.extensions['@typograph/legacy']).toMatchObject({
      sourceVersion: '1.2.0',
      unknownFields: { vendorField: { keep: 'me' } },
    })
  })

  it('rejects runtime documents with undefined array entries instead of stripping them', () => {
    const legacy = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Legacy',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      extensions: {
        '@acme/notes': {
          items: ['ok', undefined, 'also'],
        },
      },
    }

    expect(() =>
      migrateDocument(legacy as never, { createdWith: '0.1.0', discardHistory: true })
    ).toThrow(/undefined/)
  })

  it('rejects malformed legacy input without producing an empty document', () => {
    expect(() =>
      migrateDocument(
        { kind: 'orchestrator.graph', version: '1.0.0', snapshot: { nodes: 'bad' } },
        { createdWith: '0.1.0' }
      )
    ).toThrow(/Invalid legacy Typograph document/)
  })

  it('reports legacy documents without mutating them during inspection', () => {
    const raw = {
      kind: 'orchestrator.graph',
      version: '1.0.0',
      title: 'Legacy',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
    }
    expect(inspectDocument(raw)).toMatchObject({ format: 'legacy', migrationRequired: true })
    expect(raw.kind).toBe('orchestrator.graph')
  })

  it('enforces minimum runtime versions', () => {
    const document = {
      ...createDocument({ createdWith: '0.1.0' }),
      minimumRuntimeVersion: '0.2.0',
    }
    expect(() => assertRuntimeCompatibility(document, '0.1.9')).toThrow(/requires Typograph/)
    expect(() => assertRuntimeCompatibility(document, '0.2.0')).not.toThrow()
  })

  it('loadGraphDocFromJson preserves canonical adjunct fields and rejects invalid declarations', () => {
    const canonical = {
      ...createDocument({ createdWith: '0.1.0', title: 'Contract Load' }),
      typeDependencies: [
        {
          id: '@acme/platform-types',
          version: '1.0.0',
          integrity: 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        },
      ],
      metadata: { owner: 'qa' },
      templates: { blank: { nodes: [], edges: [] } },
      snapshot: {
        nodes: [{ id: 'n1', type: 'service', label: 'One', position: { x: 0, y: 0 }, data: {} }],
        edges: [],
      },
    }

    const loaded = loadGraphDocFromJson(canonical)
    expect(loaded.kind).toBe('orchestrator.graph')
    expect(loaded.snapshot.nodes.map((node) => node.id)).toEqual(['n1'])
    expect(loaded.typeDependencies).toEqual(canonical.typeDependencies)
    expect(loaded.metadata).toEqual(canonical.metadata)
    expect(loaded.templates).toEqual(canonical.templates)

    expect(() =>
      loadGraphDocFromJson({
        kind: 'typograph.document',
        schemaVersion: '3.0.0',
        createdWith: '0.1.0',
      })
    ).toThrow(DocumentContractError)

    const serialized = exportGraphDocAsTypographDocument(loaded, { createdWith: '0.1.0' })
    expect(JSON.parse(serialized).kind).toBe('typograph.document')
    expect(loadGraphDocFromJson(JSON.parse(serialized)).typeDependencies).toEqual(
      canonical.typeDependencies
    )
  })

  it('strips undefined metadata fields when exporting runtime graphs', () => {
    const serialized = exportGraphDocAsTypographDocument(
      {
        kind: 'orchestrator.graph',
        version: '1.1.0',
        title: 'Undefined metadata',
        theme: 'neutral',
        snapshot: { nodes: [], edges: [] },
        events: [],
        metadata: {
          id: 'current',
          userId: undefined,
        },
      },
      { createdWith: '0.1.0' }
    )
    const exported = JSON.parse(serialized)
    expect(exported.kind).toBe('typograph.document')
    expect(exported.metadata).toEqual({ id: 'current' })
  })
})
