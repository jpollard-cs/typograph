import { describe, it, expect } from 'vitest'
import { GraphDoc, GraphNode, NodeTypeEnum, DEFAULT_DOC } from '../graphSchema'

describe('graphSchema', () => {
    it('should validate a correct document', () => {
        const validDoc = {
            kind: 'orchestrator.graph',
            version: '1.0.0',
            title: 'Test Doc',
            theme: 'neutral',
            snapshot: {
                nodes: [
                    { id: '1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 }, data: {} }
                ],
                edges: []
            },
            events: []
        }

        const result = GraphDoc.safeParse(validDoc)
        expect(result.success).toBe(true)
    })

    it('should fail on invalid kind', () => {
        const invalidDoc = {
            kind: 'wrong.kind',
            version: '1.0.0',
            snapshot: { nodes: [], edges: [] }
        }

        const result = GraphDoc.safeParse(invalidDoc)
        expect(result.success).toBe(false)
    })

    it('should validate dynamic node types', () => {
        const node = {
            id: '1',
            type: 'custom-service', // Dynamic type
            label: 'Service',
            position: { x: 0, y: 0 },
            data: {}
        }

        const result = GraphNode.safeParse(node)
        expect(result.success).toBe(true)
    })

    it('should validate node with optional data', () => {
        const node = {
            id: '1',
            type: 'box',
            label: 'Node',
            position: { x: 0, y: 0 },
            data: {
                description: 'A test node',
                tags: ['test', 'unit']
            }
        }

        const result = GraphNode.safeParse(node)
        expect(result.success).toBe(true)
    })

    it('should have correct default layout configuration', () => {
        // Verify DEFAULT_DOC has the optimal layout settings for demo
        expect(DEFAULT_DOC.configuration?.layout?.algorithm).toBe('mrtree')
        expect(DEFAULT_DOC.configuration?.layout?.direction).toBe('RIGHT')
        expect(DEFAULT_DOC.configuration?.layout?.edgeRouting).toBe('POLYLINE')
        expect(DEFAULT_DOC.configuration?.layout?.nodeSpacing).toBe(165)
        expect(DEFAULT_DOC.configuration?.layout?.layerSpacing).toBe(250)
    })
})
