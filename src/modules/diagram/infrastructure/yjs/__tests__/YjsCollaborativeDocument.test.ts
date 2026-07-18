import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

import { YjsCollaborativeDocument } from '../YjsCollaborativeDocument'

import type { EdgeDTO, StateChange } from '../../../domain/collaboration/CollaborativeDocument'
import type { NodeDTO } from '../../../domain/models/Node'

// Mock IndexedDB persistence to avoid actual DB operations in tests
vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: vi.fn().mockImplementation(() => ({
    whenSynced: Promise.resolve(),
    destroy: vi.fn(),
  })),
}))

describe('YjsCollaborativeDocument', () => {
  let doc: YjsCollaborativeDocument

  beforeEach(async () => {
    doc = await YjsCollaborativeDocument.create('test-doc-' + Date.now(), undefined, false)
  })

  afterEach(() => {
    doc.destroy()
  })

  describe('Node Operations', () => {
    const sampleNode: NodeDTO = {
      id: 'node-1',
      type: 'service',
      label: 'API Gateway',
      position: { x: 100, y: 200 },
      data: { description: 'Main entry point' },
    }

    it('should add a node', () => {
      doc.addNode(sampleNode)

      const retrieved = doc.getNode('node-1')
      expect(retrieved).toEqual(sampleNode)
    })

    it('should update a node', () => {
      doc.addNode(sampleNode)
      doc.updateNode('node-1', { label: 'Updated Gateway' })

      const retrieved = doc.getNode('node-1')
      expect(retrieved?.label).toBe('Updated Gateway')
      expect(retrieved?.type).toBe('service') // Unchanged
    })

    it('should move a node', () => {
      doc.addNode(sampleNode)
      doc.moveNode('node-1', { x: 300, y: 400 })

      const retrieved = doc.getNode('node-1')
      expect(retrieved?.position).toEqual({ x: 300, y: 400 })
    })

    it('should remove a node', () => {
      doc.addNode(sampleNode)
      doc.removeNode('node-1')

      const retrieved = doc.getNode('node-1')
      expect(retrieved).toBeUndefined()
    })

    it('should not modify non-existent nodes', () => {
      doc.updateNode('non-existent', { label: 'Test' })
      doc.moveNode('non-existent', { x: 0, y: 0 })
      doc.removeNode('non-existent')

      // Should not throw
      expect(doc.getNode('non-existent')).toBeUndefined()
    })
  })

  describe('Edge Operations', () => {
    const node1: NodeDTO = {
      id: 'node-1',
      type: 'service',
      label: 'Service A',
      position: { x: 0, y: 0 },
      data: {},
    }

    const node2: NodeDTO = {
      id: 'node-2',
      type: 'service',
      label: 'Service B',
      position: { x: 200, y: 0 },
      data: {},
    }

    const sampleEdge: EdgeDTO = {
      id: 'edge-1',
      source: 'node-1',
      target: 'node-2',
      label: 'calls',
    }

    beforeEach(() => {
      doc.addNode(node1)
      doc.addNode(node2)
    })

    it('should add an edge', () => {
      doc.addEdge(sampleEdge)

      const retrieved = doc.getEdge('edge-1')
      expect(retrieved).toEqual(sampleEdge)
    })

    it('should update an edge', () => {
      doc.addEdge(sampleEdge)
      doc.updateEdge('edge-1', { label: 'invokes' })

      const retrieved = doc.getEdge('edge-1')
      expect(retrieved?.label).toBe('invokes')
      expect(retrieved?.source).toBe('node-1') // Unchanged
    })

    it('should remove an edge', () => {
      doc.addEdge(sampleEdge)
      doc.removeEdge('edge-1')

      const retrieved = doc.getEdge('edge-1')
      expect(retrieved).toBeUndefined()
    })
  })

  describe('State Access', () => {
    it('should return complete graph state', () => {
      const node1: NodeDTO = {
        id: 'n1',
        type: 'agent',
        label: 'Agent 1',
        position: { x: 0, y: 0 },
        data: {},
      }
      const node2: NodeDTO = {
        id: 'n2',
        type: 'tool',
        label: 'Tool 1',
        position: { x: 100, y: 0 },
        data: {},
      }
      const edge: EdgeDTO = {
        id: 'e1',
        source: 'n1',
        target: 'n2',
      }

      doc.addNode(node1)
      doc.addNode(node2)
      doc.addEdge(edge)
      doc.updateMetadata({ title: 'Test Graph', theme: 'dark' })

      const state = doc.getState()

      expect(state.nodes.size).toBe(2)
      expect(state.edges.size).toBe(1)
      expect(state.meta.title).toBe('Test Graph')
      expect(state.meta.theme).toBe('dark')
    })

    it('should return defensive copies of state', () => {
      const node: NodeDTO = {
        id: 'n1',
        type: 'service',
        label: 'Original',
        position: { x: 0, y: 0 },
        data: {},
      }
      doc.addNode(node)

      const retrieved = doc.getNode('n1')
      if (retrieved) {
        retrieved.label = 'Modified'
      }

      // Original should be unchanged
      expect(doc.getNode('n1')?.label).toBe('Original')
    })
  })

  describe('Transactions', () => {
    it('should batch mutations in a transaction', () => {
      const changes: StateChange[] = []
      doc.onChange((change) => changes.push(change))

      doc.transact(() => {
        doc.addNode({
          id: 'n1',
          type: 'service',
          label: 'Node 1',
          position: { x: 0, y: 0 },
          data: {},
        })
        doc.addNode({
          id: 'n2',
          type: 'service',
          label: 'Node 2',
          position: { x: 100, y: 0 },
          data: {},
        })
      })

      // Both nodes should exist
      expect(doc.getNode('n1')).toBeDefined()
      expect(doc.getNode('n2')).toBeDefined()
    })
  })

  describe('Change Observation', () => {
    it('should notify on node add', () => {
      const changes: StateChange[] = []
      doc.onChange((change) => changes.push(change))

      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      expect(changes.length).toBeGreaterThan(0)
      expect(changes[0].nodes.some((n) => n.type === 'add' && n.nodeId === 'n1')).toBe(true)
    })

    it('should notify on node update', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Original',
        position: { x: 0, y: 0 },
        data: {},
      })

      const changes: StateChange[] = []
      doc.onChange((change) => changes.push(change))

      doc.updateNode('n1', { label: 'Updated' })

      expect(changes.some((c) => c.nodes.some((n) => n.type === 'update'))).toBe(true)
    })

    it('should notify on node delete', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      const changes: StateChange[] = []
      doc.onChange((change) => changes.push(change))

      doc.removeNode('n1')

      expect(changes.some((c) => c.nodes.some((n) => n.type === 'delete'))).toBe(true)
    })

    it('should allow unsubscribing from changes', () => {
      const changes: StateChange[] = []
      const unsubscribe = doc.onChange((change) => changes.push(change))

      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test 1',
        position: { x: 0, y: 0 },
        data: {},
      })

      const countAfterFirst = changes.length

      unsubscribe()

      doc.addNode({
        id: 'n2',
        type: 'service',
        label: 'Test 2',
        position: { x: 100, y: 0 },
        data: {},
      })

      // Should not have received the second change
      expect(changes.length).toBe(countAfterFirst)
    })
  })

  describe('Undo/Redo', () => {
    it('should support undo', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      expect(doc.getNode('n1')).toBeDefined()

      const undoManager = doc.getUndoManager()
      expect(undoManager.canUndo()).toBe(true)

      undoManager.undo()

      expect(doc.getNode('n1')).toBeUndefined()
    })

    it('should support redo', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      const undoManager = doc.getUndoManager()
      undoManager.undo()

      expect(doc.getNode('n1')).toBeUndefined()
      expect(undoManager.canRedo()).toBe(true)

      undoManager.redo()

      expect(doc.getNode('n1')).toBeDefined()
    })

    it('should clear undo stack', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      const undoManager = doc.getUndoManager()
      expect(undoManager.canUndo()).toBe(true)

      undoManager.clear()

      expect(undoManager.canUndo()).toBe(false)
    })
  })

  describe('Export/Import', () => {
    it('should export to JSON', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })
      doc.updateMetadata({ title: 'Export Test' })

      const exported = doc.exportJSON()

      expect(exported.nodes).toHaveLength(1)
      expect(exported.nodes[0].id).toBe('n1')
      expect(exported.meta.title).toBe('Export Test')
    })

    it('should export to binary', () => {
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Test',
        position: { x: 0, y: 0 },
        data: {},
      })

      const binary = doc.exportBinary()

      expect(binary).toBeInstanceOf(Uint8Array)
      expect(binary.length).toBeGreaterThan(0)
    })

    it('should import from binary', async () => {
      // Create and populate first doc
      doc.addNode({
        id: 'n1',
        type: 'service',
        label: 'Original',
        position: { x: 0, y: 0 },
        data: {},
      })
      const binary = doc.exportBinary()

      // Create new doc and import
      const doc2 = await YjsCollaborativeDocument.create('test-doc-import', undefined, false)
      doc2.importBinary(binary)

      expect(doc2.getNode('n1')).toBeDefined()
      expect(doc2.getNode('n1')?.label).toBe('Original')

      doc2.destroy()
    })
  })

  describe('Metadata', () => {
    it('should update title', () => {
      doc.updateMetadata({ title: 'New Title' })

      const state = doc.getState()
      expect(state.meta.title).toBe('New Title')
    })

    it('should update theme', () => {
      doc.updateMetadata({ theme: 'dark' })

      const state = doc.getState()
      expect(state.meta.theme).toBe('dark')
    })

    it('should update configuration', () => {
      doc.updateMetadata({ configuration: { custom: 'value' } })

      const state = doc.getState()
      expect(state.meta.configuration).toEqual({ custom: 'value' })
    })

    it('should partially update metadata', () => {
      doc.updateMetadata({ title: 'Title 1' })
      doc.updateMetadata({ theme: 'blueprint' })

      const state = doc.getState()
      expect(state.meta.title).toBe('Title 1')
      expect(state.meta.theme).toBe('blueprint')
    })
  })

  describe('createFromState', () => {
    it('should initialize from existing state', async () => {
      const initialState = {
        nodes: new Map([
          [
            'n1',
            {
              id: 'n1',
              type: 'service',
              label: 'Existing Node',
              position: { x: 50, y: 50 },
              data: {},
            },
          ],
        ]),
        edges: new Map([
          [
            'e1',
            {
              id: 'e1',
              source: 'n1',
              target: 'n1', // Self-loop for simplicity
            },
          ],
        ]),
        meta: {
          title: 'Migrated Graph',
          theme: 'light' as const,
          typeDependencies: [],
        },
      }

      const migratedDoc = await YjsCollaborativeDocument.createFromState(
        'migrated-doc',
        initialState,
        undefined,
        false
      )

      expect(migratedDoc.getNode('n1')?.label).toBe('Existing Node')
      expect(migratedDoc.getEdge('e1')).toBeDefined()
      expect(migratedDoc.getState().meta.title).toBe('Migrated Graph')
      expect(migratedDoc.getState().meta.typeDependencies).toEqual([])

      // Undo stack should be cleared after migration
      expect(migratedDoc.getUndoManager().canUndo()).toBe(false)

      migratedDoc.destroy()
    })
  })
})
