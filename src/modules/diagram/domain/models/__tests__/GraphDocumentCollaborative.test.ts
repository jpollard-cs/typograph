import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

import { YjsGraphRepository } from '../../../infrastructure/yjs/YjsGraphRepository'
import { NodeId, EdgeId } from '../../shared/EntityId'
import { Edge } from '../Edge'
import { GraphDocument } from '../GraphDocument'
import { Node } from '../Node'
import { Position } from '../Position'

import type { RepositoryChange } from '../../repositories/IGraphStateRepository'

// Mock IndexedDB persistence
vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: vi.fn().mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: vi.fn(),
  })),
}))

describe('GraphDocument Repository Integration', () => {
  let doc: GraphDocument
  let repo: YjsGraphRepository

  beforeEach(async () => {
    const result = GraphDocument.create({ title: 'Repository Test' })
    doc = result.getValue()

    repo = new YjsGraphRepository(false) // disable IndexedDB in tests
    await repo.initialize('test-repo-' + Date.now())
    doc.attachRepository(repo)
  })

  afterEach(() => {
    doc.destroy()
    repo.dispose()
  })

  const createNode = (id: string, label: string): Node => {
    return Node.create({
      id,
      type: 'service',
      label,
      position: Position.create(0, 0).getValue(),
    }).getValue()
  }

  const createEdge = (id: string, source: string, target: string): Edge => {
    return new Edge(EdgeId.fromString(id).getValue(), source, target)
  }

  describe('attachRepository', () => {
    it('should mark document as having repository after attach', () => {
      expect(doc.hasRepository).toBe(true)
    })

    it('should expose repository', () => {
      expect(doc.repository).toBe(repo)
    })
  })

  describe('detachRepository', () => {
    it('should mark document as not having repository after detach', () => {
      doc.detachRepository()
      expect(doc.hasRepository).toBe(false)
    })

    it('should clear repository reference', () => {
      doc.detachRepository()
      expect(doc.repository).toBeUndefined()
    })
  })

  describe('Node Operations (Repository Mode)', () => {
    it('should add node through repository', () => {
      const node = createNode('n1', 'Test Node')
      doc.addNode(node)

      // Should exist in repository
      expect(repo.getNode('n1')).toBeDefined()
      expect(repo.getNode('n1')?.label).toBe('Test Node')
    })

    it('should update node through repository', () => {
      const node = createNode('n1', 'Original')
      doc.addNode(node)

      doc.updateNode('n1', { label: 'Updated' })

      expect(repo.getNode('n1')?.label).toBe('Updated')
    })

    it('should move node through repository', () => {
      const node = createNode('n1', 'Test')
      doc.addNode(node)

      const nodeId = NodeId.fromString('n1').getValue()
      doc.moveNode(nodeId, { x: 100, y: 200 })

      expect(repo.getNode('n1')?.position).toEqual({ x: 100, y: 200 })
    })

    it('should remove node through repository', () => {
      const node = createNode('n1', 'Test')
      doc.addNode(node)

      doc.removeNodes(['n1'])

      expect(repo.getNode('n1')).toBeUndefined()
    })
  })

  describe('Edge Operations (Repository Mode)', () => {
    beforeEach(() => {
      doc.addNode(createNode('n1', 'Node 1'))
      doc.addNode(createNode('n2', 'Node 2'))
    })

    it('should add edge through repository', () => {
      const edge = createEdge('e1', 'n1', 'n2')
      doc.addEdge(edge)

      expect(repo.getEdge('e1')).toBeDefined()
      expect(repo.getEdge('e1')?.source).toBe('n1')
    })

    it('should update edge through repository', () => {
      const edge = createEdge('e1', 'n1', 'n2')
      doc.addEdge(edge)

      doc.updateEdge('e1', { label: 'connection' })

      expect(repo.getEdge('e1')?.label).toBe('connection')
    })

    it('should remove edge through repository', () => {
      const edge = createEdge('e1', 'n1', 'n2')
      doc.addEdge(edge)

      doc.removeEdge(EdgeId.fromString('e1').getValue())

      expect(repo.getEdge('e1')).toBeUndefined()
    })

    it('should remove connected edges when node is removed', () => {
      const edge = createEdge('e1', 'n1', 'n2')
      doc.addEdge(edge)

      doc.removeNodes(['n1'])

      expect(repo.getEdge('e1')).toBeUndefined()
    })
  })

  describe('Undo/Redo (Repository Mode)', () => {
    // Helper to wait for async sync
    const waitForSync = () => new Promise<void>((resolve) => queueMicrotask(resolve))

    it('should delegate canUndo to repository', async () => {
      expect(doc.canUndo()).toBe(false)

      doc.addNode(createNode('n1', 'Test'))
      await waitForSync()

      expect(doc.canUndo()).toBe(true)
    })

    it('should delegate undo to repository', async () => {
      doc.addNode(createNode('n1', 'Test'))
      await waitForSync()
      expect(doc.nodes).toHaveLength(1)

      doc.undo()
      await waitForSync()

      expect(doc.nodes).toHaveLength(0)
    })

    it('should delegate redo to repository', async () => {
      doc.addNode(createNode('n1', 'Test'))
      await waitForSync()

      doc.undo()
      await waitForSync()
      expect(doc.nodes).toHaveLength(0)

      doc.redo()
      await waitForSync()

      expect(doc.nodes).toHaveLength(1)
    })
  })

  describe('Change Notifications', () => {
    it('should notify on repository changes', async () => {
      const changes: RepositoryChange[] = []
      doc.onRepositoryChange((change) => changes.push(change))

      doc.addNode(createNode('n1', 'Test'))

      // Wait for microtask queue to flush (notifications are async)
      await new Promise<void>((resolve) => queueMicrotask(resolve))

      expect(changes.length).toBeGreaterThan(0)
    })

    it('should allow unsubscribing from changes', async () => {
      const changes: RepositoryChange[] = []
      const unsubscribe = doc.onRepositoryChange((change) => changes.push(change))

      doc.addNode(createNode('n1', 'Test'))
      await new Promise<void>((resolve) => queueMicrotask(resolve))
      const countAfterFirst = changes.length

      unsubscribe()

      doc.addNode(createNode('n2', 'Test 2'))
      await new Promise<void>((resolve) => queueMicrotask(resolve))

      expect(changes.length).toBe(countAfterFirst)
    })
  })

  describe('Domain Event Notifications', () => {
    it('should emit domain events for plugins', () => {
      const events: any[] = []
      doc.onDomainEvent((event) => events.push(event))

      doc.addNode(createNode('n1', 'Test'))

      expect(events.length).toBeGreaterThan(0)
      expect(events[0].type).toBe('NodeCreated')
    })
  })

  describe('Layout Operations', () => {
    it('should apply layout through repository', () => {
      doc.addNode(createNode('n1', 'Test'))
      doc.addNode(createNode('n2', 'Test 2'))

      doc.applyLayout([
        { nodeId: 'n1', x: 50, y: 50 },
        { nodeId: 'n2', x: 150, y: 150 },
      ])

      expect(repo.getNode('n1')?.position).toEqual({ x: 50, y: 50 })
      expect(repo.getNode('n2')?.position).toEqual({ x: 150, y: 150 })
    })
  })

  describe('Configuration Updates', () => {
    it('should sync configuration to repository', () => {
      doc.updateConfiguration({
        constraints: { allowCycles: false },
      })

      const metadata = repo.getMetadata()
      expect(metadata.configuration).toBeDefined()
    })
  })

  describe('State Synchronization', () => {
    it('should sync state from repository on attach', async () => {
      // Create a new repo with existing data
      const existingRepo = new YjsGraphRepository(false)
      await existingRepo.initialize('existing-' + Date.now())
      existingRepo.saveNode({
        id: 'pre-existing',
        type: 'service',
        label: 'Pre-existing Node',
        position: { x: 0, y: 0 },
        data: {},
      })

      // Create new doc and attach
      const newDoc = GraphDocument.create({ title: 'New Doc' }).getValue()
      newDoc.attachRepository(existingRepo)

      // Should have synced the pre-existing node
      expect(newDoc.nodes.find((n) => n.id.toString() === 'pre-existing')).toBeDefined()

      newDoc.destroy()
      existingRepo.dispose()
    })

    it('should push local state to repository', async () => {
      // Create a fresh doc without any repository attached
      const freshDoc = GraphDocument.create({ title: 'Fresh Doc' }).getValue()

      // Add nodes in legacy mode (no repository)
      freshDoc.addNode(createNode('local-n1', 'Local Node'))
      expect(freshDoc.nodes).toHaveLength(1)

      // Create fresh repo
      const freshRepo = new YjsGraphRepository(false)
      await freshRepo.initialize('fresh-' + Date.now())

      // Attach with skipInitialSync to preserve local state for migration
      freshDoc.attachRepository(freshRepo, { skipInitialSync: true })
      freshDoc.pushToRepository()

      // Verify the node was pushed
      expect(freshRepo.getNode('local-n1')).toBeDefined()

      freshDoc.destroy()
      freshRepo.dispose()
    })
  })

  describe('Mixed Mode (Fallback to Legacy)', () => {
    it('should work in legacy mode when no repository', () => {
      doc.detachRepository()

      const node = createNode('legacy-n1', 'Legacy Node')
      doc.addNode(node)

      expect(doc.nodes).toHaveLength(1)
      expect(doc.hasRepository).toBe(false)
    })

    it('should support legacy undo/redo when no repository', () => {
      doc.detachRepository()

      doc.addNode(createNode('n1', 'Test'))
      expect(doc.nodes).toHaveLength(1)

      doc.undo()
      expect(doc.nodes).toHaveLength(0)

      doc.redo()
      expect(doc.nodes).toHaveLength(1)
    })
  })
})
