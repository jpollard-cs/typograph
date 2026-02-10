import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GraphDocument } from '../../../domain/models/GraphDocument'
import { YjsGraphRepository } from '../../../infrastructure/yjs/YjsGraphRepository'
import { CollaborativeDiagramService } from '../CollaborativeDiagramService'

vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: vi.fn().mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: vi.fn(),
  })),
}))

describe('CollaborativeDiagramService', () => {
  let service: CollaborativeDiagramService
  let repo: YjsGraphRepository

  beforeEach(async () => {
    const created = GraphDocument.create({ title: 'Service Test' })
    expect(created.isSuccess()).toBe(true)

    repo = new YjsGraphRepository(false)
    await repo.initialize(`service-test-${Date.now()}`)

    service = new CollaborativeDiagramService(created.getValue())
    service.connect(repo, { migrateExistingState: true })

    const added = service.addNode({
      id: 'n1',
      type: 'service',
      label: 'Node 1',
      position: { x: 0, y: 0 },
      data: { kind: 'service' },
    })
    expect(added.isSuccess()).toBe(true)
  })

  afterEach(() => {
    service.dispose()
    repo.dispose()
  })

  it('updates persisted node type when updateNode receives a type patch', () => {
    const result = service.updateNode('n1', { type: 'repo' })
    expect(result.isSuccess()).toBe(true)

    const persisted = repo.getNode('n1')
    expect(persisted?.type).toBe('repo')
    expect(persisted?.data.kind).toBe('repo')

    const viewModel = service.getNodes().find((n) => n.id === 'n1')
    expect(viewModel?.type).toBe('repo')
    expect(viewModel?.data.kind).toBe('repo')
  })

  it('respects explicit data.kind when changing type', () => {
    const result = service.updateNode('n1', {
      type: 'repo',
      data: { kind: 'custom-kind' },
    })
    expect(result.isSuccess()).toBe(true)

    const persisted = repo.getNode('n1')
    expect(persisted?.type).toBe('repo')
    expect(persisted?.data.kind).toBe('custom-kind')
  })
})
