import { describe, it, expect } from 'vitest'
import { applyEvent, newEvent, replay } from '../history'
import { GraphDoc } from '../graphSchema'

describe('history', () => {
    it('should apply add_node event', () => {
        const doc = GraphDoc.parse({
            kind: 'orchestrator.graph',
            version: '1.0.0',
            title: 'Test Doc',
            theme: 'neutral',
            snapshot: { nodes: [], edges: [] },
            events: []
        })

        const event = newEvent('add_node', {
            node: {
                id: 'node-1',
                type: 'box',
                label: 'Test Node',
                position: { x: 0, y: 0 },
                data: {}
            }
        })

        const newState = applyEvent(doc.snapshot, event)
        expect(newState.nodes).toHaveLength(1)
        expect(newState.nodes[0].id).toBe('node-1')
    })

    it('should apply move_node event', () => {
        const doc = GraphDoc.parse({
            kind: 'orchestrator.graph',
            version: '1.0.0',
            title: 'Test Doc',
            theme: 'neutral',
            snapshot: {
                nodes: [{ id: 'node-1', type: 'box', label: 'Test', position: { x: 0, y: 0 }, data: {} }],
                edges: []
            },
            events: []
        })

        const event = newEvent('move_node', {
            id: 'node-1',
            position: { x: 100, y: 100 }
        })

        const newState = applyEvent(doc.snapshot, event)
        expect(newState.nodes[0].position).toEqual({ x: 100, y: 100 })
    })

    it('should replay events correctly', () => {
        const events = [
            newEvent('add_node', { id: '1', type: 'box', label: 'A', position: { x: 0, y: 0 } }),
            newEvent('add_node', { id: '2', type: 'box', label: 'B', position: { x: 100, y: 0 } }),
            newEvent('add_edge', { id: 'e1', source: '1', target: '2' })
        ]

        const doc = GraphDoc.parse({
            kind: 'orchestrator.graph',
            version: '1.0.0',
            title: 'Test',
            theme: 'neutral',
            snapshot: { nodes: [], edges: [] },
            events: events
        })

        const state = replay(doc, events.length)
        expect(state.nodes).toHaveLength(2)
        expect(state.edges).toHaveLength(1)
    })

    it('should undo node deletion correctly', () => {
        // Create events: add node, add edge, then delete node (with edge)
        const events = [
            newEvent('add_node', { node: { id: 'node-1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 }, data: {} } }),
            newEvent('add_node', { node: { id: 'node-2', type: 'box', label: 'Node 2', position: { x: 100, y: 0 }, data: {} } }),
            newEvent('add_edge', { edge: { id: 'edge-1', source: 'node-1', target: 'node-2', data: {} } }),
            // Delete edge first, then node (as the app does)
            newEvent('remove_edge', { id: 'edge-1' }),
            newEvent('remove_node', { id: 'node-1' })
        ]

        const doc = GraphDoc.parse({
            kind: 'orchestrator.graph',
            version: '1.0.0',
            title: 'Test Undo',
            theme: 'neutral',
            snapshot: { nodes: [], edges: [] },
            events: events
        })

        // After all events: should have 1 node, 0 edges
        const stateAfterDelete = replay(doc, events.length)
        expect(stateAfterDelete.nodes).toHaveLength(1)
        expect(stateAfterDelete.nodes[0].id).toBe('node-2')
        expect(stateAfterDelete.edges).toHaveLength(0)

        // Undo once (remove_node): should have 2 nodes, 0 edges
        const stateAfterUndoNode = replay(doc, events.length - 1)
        expect(stateAfterUndoNode.nodes).toHaveLength(2)
        expect(stateAfterUndoNode.edges).toHaveLength(0)

        // Undo twice (remove_edge): should have 2 nodes, 1 edge
        const stateAfterUndoEdge = replay(doc, events.length - 2)
        expect(stateAfterUndoEdge.nodes).toHaveLength(2)
        expect(stateAfterUndoEdge.edges).toHaveLength(1)
        expect(stateAfterUndoEdge.edges[0].id).toBe('edge-1')

        // Verify the restored node has correct data
        const restoredNode = stateAfterUndoEdge.nodes.find(n => n.id === 'node-1')
        expect(restoredNode).toBeDefined()
        expect(restoredNode?.label).toBe('Node 1')
    })
})
