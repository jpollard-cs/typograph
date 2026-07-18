import {
  INTEGRITY_A,
  INTEGRITY_B,
  editedDocument,
  fixtureDocument,
  fixtureNode,
} from '../../__tests__/documentFixtures'
import { CORE_DOCUMENT_MERGE_POLICY } from '../../domain/collectionPolicies'
import { diffTypographDocuments } from '../diffTypographDocuments'

function diff(before: unknown, after: unknown): ReturnType<typeof diffTypographDocuments> {
  return diffTypographDocuments({ after, before, policy: CORE_DOCUMENT_MERGE_POLICY })
}

describe('diffTypographDocuments', () => {
  it('reports identical documents', () => {
    const document = fixtureDocument()
    expect(diff(document, structuredClone(document))).toEqual({ changes: [], status: 'identical' })
  })

  it('ignores reordering of identity collections', () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes.reverse()
      document.snapshot.edges.reverse()
    })

    expect(diff(before, after)).toEqual({ changes: [], status: 'identical' })
  })

  it('ignores reordering of atomic keyed collections', () => {
    const before = editedDocument(fixtureDocument(), (document) => {
      document.typeDependencies = [
        { id: '@acme/first', integrity: INTEGRITY_A, version: '1.0.0' },
        { id: '@acme/second', integrity: INTEGRITY_B, version: '2.0.0' },
      ]
    })
    const after = editedDocument(before, (document) => {
      document.typeDependencies?.reverse()
    })

    expect(diff(before, after)).toEqual({ changes: [], status: 'identical' })
  })

  it('reports entity fields by stable ID instead of array index', () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes[1].label = 'Queue'
    })

    expect(diff(before, after)).toMatchObject({
      changes: [
        {
          after: 'Queue',
          before: 'B',
          kind: 'changed',
          path: '/snapshot/nodes/b/label',
        },
      ],
      status: 'different',
    })
  })

  it('reports position and edge topology as atomic values', () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes[0].position = { x: 10, y: 20 }
      document.snapshot.edges[0].sourceHandle = 'source-right'
    })

    const result = diff(before, after)
    expect(result.status).toBe('different')
    if (result.status !== 'different') return
    expect(result.changes.map(({ path }) => path)).toEqual([
      '/snapshot/edges/a-b/endpoints',
      '/snapshot/nodes/a/position',
    ])
  })

  it('reports entity additions and removals', () => {
    const before = fixtureDocument([fixtureNode('a'), fixtureNode('b')], [])
    const after = editedDocument(before, (document) => {
      document.snapshot.nodes = [fixtureNode('b'), fixtureNode('c')]
    })

    const result = diff(before, after)
    expect(result.status).toBe('different')
    if (result.status !== 'different') return
    expect(result.changes.map(({ kind, path }) => ({ kind, path }))).toEqual([
      { kind: 'removed', path: '/snapshot/nodes/a' },
      { kind: 'added', path: '/snapshot/nodes/c' },
    ])
  })

  it('reports ordered arrays and dependency lock entries at their value boundaries', () => {
    const before = editedDocument(fixtureDocument(), (document) => {
      document.configuration.quickActionTypes = ['service']
      document.typeDependencies = [{ id: '@acme/types', integrity: INTEGRITY_A, version: '1.0.0' }]
    })
    const after = editedDocument(before, (document) => {
      document.configuration.quickActionTypes = ['queue', 'service']
      document.typeDependencies = [{ id: '@acme/types', integrity: INTEGRITY_B, version: '2.0.0' }]
    })

    const result = diff(before, after)
    expect(result.status).toBe('different')
    if (result.status !== 'different') return
    expect(result.changes.map(({ path }) => path)).toEqual([
      '/configuration/quickActionTypes',
      '/typeDependencies/@acme~1types',
    ])
  })

  it('rejects aggregate-invalid input', () => {
    const before = fixtureDocument()
    const after = editedDocument(before, (document) => {
      document.snapshot.edges[0].target = 'missing'
    })

    expect(diff(before, after)).toMatchObject({
      errors: [{ code: 'invalid-aggregate', input: 'after' }],
      status: 'rejected',
    })
  })
})
