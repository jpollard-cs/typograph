import { readFile } from 'node:fs/promises'
import * as path from 'node:path'

import { TypographDocumentSchema } from '../../core/document'
import { CORE_DOCUMENT_MERGE_POLICY, mergeTypographDocuments } from '../../modules/documentMerge'

import type { TTypographDocument } from '../../core/document'

const FIXTURE_DIRECTORY = path.resolve('examples/merge-uat')

async function readFixture(relativePath: string): Promise<TTypographDocument> {
  return TypographDocumentSchema.parse(
    JSON.parse(await readFile(path.join(FIXTURE_DIRECTORY, relativePath), 'utf8'))
  )
}

async function mergeFixtureVersions({
  ours,
  theirs,
}: {
  readonly ours: string
  readonly theirs: string
}) {
  return mergeTypographDocuments({
    base: await readFixture('base.typograph.json'),
    ours: await readFixture(ours),
    policy: CORE_DOCUMENT_MERGE_POLICY,
    theirs: await readFixture(theirs),
  })
}

describe('merge UAT fixtures', () => {
  it('starts from one valid 20-node canonical document', async () => {
    const base = await readFixture('base.typograph.json')

    expect(base.snapshot.nodes).toHaveLength(20)
    expect(new Set(base.snapshot.nodes.map(({ id }) => id))).toHaveProperty('size', 20)
    expect(base.snapshot.edges.length).toBeGreaterThan(20)
  })

  it('combines the compatible offline edits and retains their independent intent', async () => {
    const result = await mergeFixtureVersions({
      ours: 'automatic/offline-ada.typograph.json',
      theirs: 'automatic/offline-grace.typograph.json',
    })

    expect(result.status).toBe('merged')
    if (result.status !== 'merged') return

    const nodeIds = result.document.snapshot.nodes.map(({ id }) => id)
    expect(nodeIds).toHaveLength(21)
    expect(nodeIds).toContain('fraud-screening')
    expect(nodeIds).toContain('returns-service')
    expect(nodeIds).not.toContain('legacy-reports')

    const orderDescription = result.document.snapshot.nodes.find(({ id }) => id === 'order-service')
      ?.data.description
    expect(orderDescription).toContain('# Order orchestration service')
    expect(orderDescription).toContain('Runbook: reviewed')

    expect(
      result.document.configuration.nodeTypes?.find(({ type }) => type === 'service')
    ).toMatchObject({ icon: 'fa-solid fa-cubes', label: 'Application service' })
    expect(result.document.extensions['io.typograph.merge-lab']).toMatchObject({
      review: { status: 'ready', votes: { approved: 1 } },
    })
    expect(result.document.typeDependencies).toHaveLength(3)
    expect(result.document.templates?.['incident-response'].nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'contain', label: 'Contain impact' }),
        expect.objectContaining({
          data: expect.objectContaining({
            description: expect.stringContaining('schedule the learning review'),
          }),
          id: 'recover',
        }),
      ])
    )
    expect(result.notices).toContainEqual(
      expect.objectContaining({ code: 'duplicate-equivalent-edge' })
    )
  })

  it('exposes the intended review taxonomy for the conflicting offline edits', async () => {
    const result = await mergeFixtureVersions({
      ours: 'conflicts/offline-ada.typograph.json',
      theirs: 'conflicts/offline-grace.typograph.json',
    })

    expect(result.status).toBe('needs-review')
    if (result.status !== 'needs-review') return

    expect(new Set(result.conflicts.map(({ kind }) => kind))).toEqual(
      new Set(['entity', 'invariant', 'layout', 'markdown', 'ordered-array', 'topology', 'value'])
    )
    expect(result.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'layout', path: '/snapshot/nodes' }),
        expect.objectContaining({
          entityId: 'checkout-policy',
          kind: 'entity',
          reason: 'concurrent-add',
        }),
        expect.objectContaining({
          entityId: 'legacy-reports',
          kind: 'entity',
          reason: 'delete-edit',
        }),
        expect.objectContaining({
          entityKind: 'type-dependency',
          kind: 'entity',
          reason: 'divergent-change',
        }),
        expect.objectContaining({
          kind: 'markdown',
          path: '/snapshot/nodes/order-service/data/description',
          reason: 'overlapping-edit',
        }),
        expect.objectContaining({
          edgeId: 'gateway-orders',
          kind: 'topology',
          path: '/snapshot/edges/gateway-orders/endpoints',
        }),
        expect.objectContaining({
          kind: 'ordered-array',
          path: '/configuration/quickActionTypes',
        }),
        expect.objectContaining({
          kind: 'ordered-array',
          path: '/extensions/io.typograph.merge-lab/review/reviewers',
        }),
        expect.objectContaining({
          kind: 'value',
          path: '/snapshot/nodes/payment-service/label',
        }),
      ])
    )

    const invariantCodes = result.conflicts.flatMap((conflict) =>
      conflict.kind === 'invariant' ? [conflict.code] : []
    )
    expect(invariantCodes).toContain('edge-target-not-found')
    expect(invariantCodes).toContain('forbidden-cycle')
  })
})
