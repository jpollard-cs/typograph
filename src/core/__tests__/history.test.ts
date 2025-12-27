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
})
