import {
  INTEGRITY_A,
  INTEGRITY_B,
  INTEGRITY_C,
  editedDocument,
  fixtureDocument,
  fixtureEdge,
  fixtureNode,
} from '../../__tests__/documentFixtures'
import { CORE_DOCUMENT_MERGE_POLICY } from '../../domain/collectionPolicies'
import { mergeTypographDocuments } from '../mergeTypographDocuments'

import type { TTypographDocument } from '../../../../core/document'

function merge(
  base: unknown,
  ours: unknown,
  theirs: unknown
): ReturnType<typeof mergeTypographDocuments> {
  return mergeTypographDocuments({
    base,
    ours,
    policy: CORE_DOCUMENT_MERGE_POLICY,
    theirs,
  })
}

function mergedDocument(result: ReturnType<typeof merge>): TTypographDocument {
  expect(result.status).toBe('merged')
  if (result.status !== 'merged') throw new Error('Expected an automatic merge')
  return result.document
}

describe('mergeTypographDocuments automatic policies', () => {
  it('takes a field changed on only one branch', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'API'
    })

    expect(mergedDocument(merge(base, ours, base)).snapshot.nodes[0].label).toBe('API')
  })

  it('takes a change both branches made identically', () => {
    const base = fixtureDocument()
    const changed = editedDocument(base, (document) => {
      document.theme = 'pastel'
    })

    expect(mergedDocument(merge(base, changed, changed)).theme).toBe('pastel')
  })

  it('combines different fields changed on the same entity', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'API'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description = 'Public interface'
    })

    const node = mergedDocument(merge(base, ours, theirs)).snapshot.nodes[0]
    expect(node.label).toBe('API')
    expect(node.data.description).toBe('Public interface')
  })

  it('combines non-overlapping Markdown edits on the same node', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.snapshot.nodes[0].data.description =
        '# API\n\nHandles incoming requests.\n\nStatus: draft\n'
    })
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description =
        '# Public API\n\nHandles incoming requests.\n\nStatus: draft\n'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description =
        '# API\n\nHandles incoming requests.\n\nStatus: approved\n'
    })

    expect(mergedDocument(merge(base, ours, theirs)).snapshot.nodes[0].data.description).toBe(
      '# Public API\n\nHandles incoming requests.\n\nStatus: approved\n'
    )
  })

  it('applies Markdown merge policy inside template graph states', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      const node = fixtureNode('step')
      node.data.doc = { markdown: '# Release\n\nOwner: team\n\nStatus: draft\n' }
      document.templates = { release: { edges: [], nodes: [node] } }
    })
    const ours = editedDocument(base, (document) => {
      document.templates!.release.nodes[0].data.doc!.markdown =
        '# Production release\n\nOwner: team\n\nStatus: draft\n'
    })
    const theirs = editedDocument(base, (document) => {
      document.templates!.release.nodes[0].data.doc!.markdown =
        '# Release\n\nOwner: team\n\nStatus: ready\n'
    })

    expect(
      mergedDocument(merge(base, ours, theirs)).templates?.release.nodes[0].data.doc?.markdown
    ).toBe('# Production release\n\nOwner: team\n\nStatus: ready\n')
  })

  it('combines different unknown extension paths', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.extensions['@acme/review'] = { status: 'draft', votes: { yes: 0 } }
    })
    const ours = editedDocument(base, (document) => {
      const extension = document.extensions['@acme/review'] as {
        status: string
        votes: { yes: number }
      }
      extension.status = 'ready'
    })
    const theirs = editedDocument(base, (document) => {
      const extension = document.extensions['@acme/review'] as {
        status: string
        votes: { yes: number }
      }
      extension.votes.yes = 1
    })

    expect(mergedDocument(merge(base, ours, theirs)).extensions['@acme/review']).toEqual({
      status: 'ready',
      votes: { yes: 1 },
    })
  })

  it('keeps unique entity additions from both branches', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('ours'))
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('theirs'))
    })

    expect(mergedDocument(merge(base, ours, theirs)).snapshot.nodes.map(({ id }) => id)).toEqual([
      'a',
      'b',
      'ours',
      'theirs',
    ])
  })

  it('retains identical concurrent additions once', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('shared'))
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('shared'))
    })

    const ids = mergedDocument(merge(base, ours, theirs)).snapshot.nodes.map(({ id }) => id)
    expect(ids.filter((id) => id === 'shared')).toHaveLength(1)
  })

  it('ignores identity-collection reordering and retains base order', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes.reverse()
    })

    expect(mergedDocument(merge(base, ours, base)).snapshot.nodes.map(({ id }) => id)).toEqual([
      'a',
      'b',
    ])
  })

  it('applies deletion against an unchanged entity', () => {
    const base = fixtureDocument([fixtureNode('a'), fixtureNode('b')], [])
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes = document.snapshot.nodes.filter(({ id }) => id !== 'b')
    })

    expect(mergedDocument(merge(base, ours, base)).snapshot.nodes.map(({ id }) => id)).toEqual([
      'a',
    ])
  })

  it('merges distinct type dependencies without coupling version and integrity', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.typeDependencies = [{ id: '@acme/ours', integrity: INTEGRITY_A, version: '1.0.0' }]
    })
    const theirs = editedDocument(base, (document) => {
      document.typeDependencies = [{ id: '@acme/theirs', integrity: INTEGRITY_B, version: '1.0.0' }]
    })

    expect(mergedDocument(merge(base, ours, theirs)).typeDependencies).toEqual([
      { id: '@acme/ours', integrity: INTEGRITY_A, version: '1.0.0' },
      { id: '@acme/theirs', integrity: INTEGRITY_B, version: '1.0.0' },
    ])
  })

  it('matches node type definitions by type and combines independent fields', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.configuration.nodeTypes = [
        { label: 'Service', style: { bgColor: '#ffffff' }, type: 'service' },
      ]
    })
    const ours = editedDocument(base, (document) => {
      document.configuration.nodeTypes![0].label = 'System'
    })
    const theirs = editedDocument(base, (document) => {
      document.configuration.nodeTypes![0].icon = 'server'
    })

    expect(mergedDocument(merge(base, ours, theirs)).configuration.nodeTypes?.[0]).toMatchObject({
      icon: 'server',
      label: 'System',
      style: { bgColor: '#ffffff' },
      type: 'service',
    })
  })

  it('applies entity policies inside template graph states', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.templates = { release: { edges: [], nodes: [fixtureNode('step')] } }
    })
    const ours = editedDocument(base, (document) => {
      document.templates!.release.nodes[0].label = 'Publish'
    })
    const theirs = editedDocument(base, (document) => {
      document.templates!.release.nodes[0].data.description = 'Ship the release'
    })

    expect(mergedDocument(merge(base, ours, theirs)).templates?.release.nodes[0]).toMatchObject({
      data: { description: 'Ship the release' },
      id: 'step',
      label: 'Publish',
    })
  })
})

describe('mergeTypographDocuments conflicts', () => {
  it('returns divergent scalar changes as data and uses ours in the candidate', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'Our API'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].label = 'Their API'
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.candidate.snapshot.nodes[0].label).toBe('Our API')
    expect(result.conflicts).toMatchObject([
      {
        kind: 'value',
        path: '/snapshot/nodes/a/label',
        reason: 'divergent-change',
      },
    ])
  })

  it('returns overlapping Markdown edits as line-aware conflict data', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.snapshot.nodes[0].data.description = '# API\n\nStatus: draft\n'
    })
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description = '# API\n\nStatus: approved\n'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].data.description = '# API\n\nStatus: rejected\n'
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.candidate.snapshot.nodes[0].data.description).toBe('# API\n\nStatus: approved\n')
    expect(result.conflicts).toMatchObject([
      {
        base: { lineCount: 1, startLine: 3, text: 'Status: draft\n' },
        kind: 'markdown',
        ours: { lineCount: 1, startLine: 3, text: 'Status: approved\n' },
        path: '/snapshot/nodes/a/data/description',
        reason: 'overlapping-edit',
        theirs: { lineCount: 1, startLine: 3, text: 'Status: rejected\n' },
      },
    ])
  })

  it('reports delete versus edit as an entity conflict', () => {
    const base = fixtureDocument([fixtureNode('a'), fixtureNode('b')], [])
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes = document.snapshot.nodes.filter(({ id }) => id !== 'b')
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[1].label = 'Edited B'
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts[0]).toMatchObject({
      entityId: 'b',
      entityKind: 'node',
      kind: 'entity',
      reason: 'delete-edit',
    })
  })

  it('reports different concurrent additions with the same ID', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes.push({ ...fixtureNode('shared'), label: 'Ours' })
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes.push({ ...fixtureNode('shared'), label: 'Theirs' })
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts[0]).toMatchObject({
      entityId: 'shared',
      kind: 'entity',
      reason: 'concurrent-add',
    })
  })

  it('treats node position as one atomic value', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes[0].position = { x: 10, y: 0 }
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes[0].position = { x: 0, y: 10 }
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toMatchObject([{ kind: 'value', path: '/snapshot/nodes/a/position' }])
  })

  it('treats edge endpoints as one topology value', () => {
    const base = fixtureDocument(
      [fixtureNode('a'), fixtureNode('b'), fixtureNode('c')],
      [fixtureEdge('edge', 'a', 'b')]
    )
    const ours = editedDocument(base, (document) => {
      document.snapshot.edges[0].target = 'c'
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.edges[0].source = 'c'
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toMatchObject([
      { edgeId: 'edge', kind: 'topology', path: '/snapshot/edges/edge/endpoints' },
    ])
  })

  it('keeps dependency lock entries atomic', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.typeDependencies = [{ id: '@acme/types', integrity: INTEGRITY_A, version: '1.0.0' }]
    })
    const ours = editedDocument(base, (document) => {
      document.typeDependencies = [{ id: '@acme/types', integrity: INTEGRITY_B, version: '2.0.0' }]
    })
    const theirs = editedDocument(base, (document) => {
      document.typeDependencies = [{ id: '@acme/types', integrity: INTEGRITY_C, version: '3.0.0' }]
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.candidate.typeDependencies?.[0]).toEqual({
      id: '@acme/types',
      integrity: INTEGRITY_B,
      version: '2.0.0',
    })
    expect(result.conflicts).toMatchObject([
      { entityKind: 'type-dependency', kind: 'entity', reason: 'divergent-change' },
    ])
  })

  it('reports concurrent ordered-list edits', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.configuration.quickActionTypes = ['service']
    })
    const ours = editedDocument(base, (document) => {
      document.configuration.quickActionTypes = ['service', 'queue']
    })
    const theirs = editedDocument(base, (document) => {
      document.configuration.quickActionTypes = ['storage', 'service']
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toMatchObject([
      { kind: 'ordered-array', path: '/configuration/quickActionTypes' },
    ])
  })

  it('uses the ordered-list rule for unknown extension arrays', () => {
    const base = editedDocument(fixtureDocument(), (document) => {
      document.extensions['@acme/review'] = { reviewers: ['ada'] }
    })
    const ours = editedDocument(base, (document) => {
      document.extensions['@acme/review'] = { reviewers: ['ada', 'grace'] }
    })
    const theirs = editedDocument(base, (document) => {
      document.extensions['@acme/review'] = { reviewers: ['linus', 'ada'] }
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toMatchObject([
      { kind: 'ordered-array', path: '/extensions/@acme~1review/reviewers' },
    ])
  })

  it('turns a combination-induced dangling edge into an invariant conflict', () => {
    const base = fixtureDocument([fixtureNode('a'), fixtureNode('b')], [])
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes = document.snapshot.nodes.filter(({ id }) => id !== 'b')
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.edges.push(fixtureEdge('new-edge', 'a', 'b'))
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toContainEqual(
      expect.objectContaining({ code: 'edge-target-not-found', kind: 'invariant' })
    )
  })

  it('turns a combination-induced forbidden cycle into an invariant conflict', () => {
    const base = editedDocument(
      fixtureDocument([fixtureNode('a'), fixtureNode('b')], []),
      (document) => {
        document.configuration.constraints = { allowCycles: false, maxNestingDepth: 5 }
      }
    )
    const ours = editedDocument(base, (document) => {
      document.snapshot.edges.push(fixtureEdge('a-b', 'a', 'b'))
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.edges.push(fixtureEdge('b-a', 'b', 'a'))
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toContainEqual(
      expect.objectContaining({ code: 'forbidden-cycle', kind: 'invariant' })
    )
  })

  it('groups substantial divergent layout changes', () => {
    const base = fixtureDocument(
      ['a', 'b', 'c', 'd', 'e'].map((id, index) => fixtureNode(id, index * 100)),
      []
    )
    const ours = editedDocument(base, (document) => {
      document.snapshot.nodes.slice(0, 4).forEach((node) => {
        node.position = { x: node.position.x + 20, y: 10 }
      })
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.nodes.slice(0, 4).forEach((node) => {
        node.position = { x: node.position.x, y: 50 }
      })
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return
    expect(result.conflicts).toHaveLength(1)
    expect(result.conflicts[0]).toMatchObject({
      kind: 'layout',
      nodeIds: ['a', 'b', 'c', 'd'],
      path: '/snapshot/nodes',
    })
  })
})

describe('mergeTypographDocuments notices and rejection', () => {
  it('returns byte-for-byte repeatable result data for equal inputs', () => {
    const base = fixtureDocument()
    const ours = editedDocument(base, (document) => {
      document.theme = 'dark'
      document.title = 'Ours'
    })
    const theirs = editedDocument(base, (document) => {
      document.theme = 'pastel'
      document.title = 'Theirs'
    })

    expect(merge(base, ours, theirs)).toEqual(merge(base, ours, theirs))
  })

  it('notices equivalent edges introduced under different IDs', () => {
    const base = fixtureDocument([fixtureNode('a'), fixtureNode('b')], [])
    const ours = editedDocument(base, (document) => {
      document.snapshot.edges.push(fixtureEdge('ours', 'a', 'b'))
    })
    const theirs = editedDocument(base, (document) => {
      document.snapshot.edges.push(fixtureEdge('theirs', 'a', 'b'))
    })

    const result = merge(base, ours, theirs)
    expect(result.status).toBe('merged')
    if (result.status !== 'merged') return
    expect(result.notices).toContainEqual(
      expect.objectContaining({
        code: 'duplicate-equivalent-edge',
        edgeIds: ['ours', 'theirs'],
      })
    )
  })

  it('notices a one-branch minimum runtime increase', () => {
    const base = fixtureDocument()
    const theirs = editedDocument(base, (document) => {
      document.minimumRuntimeVersion = '2.0.0'
    })

    const result = merge(base, base, theirs)
    expect(result.status).toBe('merged')
    if (result.status !== 'merged') return
    expect(result.notices).toContainEqual({
      branch: 'theirs',
      code: 'minimum-runtime-increased',
      message: 'Theirs increases the minimum runtime version to 2.0.0',
      version: '2.0.0',
    })
  })

  it('rejects duplicate entity IDs at the application boundary', () => {
    const base = fixtureDocument()
    const invalid = editedDocument(base, (document) => {
      document.snapshot.nodes.push(fixtureNode('a'))
    })

    const result = merge(base, invalid, base)
    expect(result).toMatchObject({
      errors: [
        {
          code: 'invalid-aggregate',
          input: 'ours',
          issues: [{ path: '/snapshot/nodes/a' }],
        },
      ],
      status: 'rejected',
    })
  })

  it('rejects malformed canonical input with actionable paths', () => {
    const base = fixtureDocument()
    const result = merge(base, { kind: 'typograph.document' }, base)

    expect(result.status).toBe('rejected')
    if (result.status !== 'rejected') return
    expect(result.errors[0]).toMatchObject({ code: 'invalid-document', input: 'ours' })
    expect(result.errors[0].issues.length).toBeGreaterThan(0)
  })

  it('rejects executable values hidden inside permissive extension data', () => {
    const base = fixtureDocument()
    const unsafe = structuredClone(base) as unknown as {
      snapshot: { edges: Array<{ data: Record<string, unknown> }> }
    }
    unsafe.snapshot.edges[0].data = { execute: () => 'not data' }

    const result = merge(base, unsafe, base)
    expect(result).toMatchObject({
      errors: [
        {
          code: 'invalid-document',
          input: 'ours',
          issues: [{ path: '/snapshot/edges/0/data/execute' }],
        },
      ],
      status: 'rejected',
    })
  })

  it('rejects cyclic object graphs before schema parsing', () => {
    const base = fixtureDocument()
    const cyclic = structuredClone(base) as unknown as Record<string, unknown>
    cyclic.metadata = cyclic

    const result = merge(base, cyclic, base)
    expect(result).toMatchObject({
      errors: [
        {
          code: 'invalid-document',
          input: 'ours',
          issues: [{ path: '/metadata' }],
        },
      ],
      status: 'rejected',
    })
  })
})
