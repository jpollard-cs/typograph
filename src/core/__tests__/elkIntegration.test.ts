import { describe, it, expect } from 'vitest'
import elkjs from 'elkjs'
import { elkLayout } from '../elkLayout'
import type { TGraphState } from '../graphSchema'

// This test file does NOT mock elkjs, so it tests the real integration
describe('elkLayout Integration', () => {
    const mockState: TGraphState = {
        nodes: [
            { id: '1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 }, data: {} },
            { id: '2', type: 'box', label: 'Node 2', position: { x: 0, y: 0 }, data: {} },
            { id: '3', type: 'box', label: 'Node 3', position: { x: 0, y: 0 }, data: {} }
        ],
        edges: [
            { id: 'e1-2', source: '1', target: '2' },
            { id: 'e2-3', source: '2', target: '3' }
            // { id: 'e3-1', source: '3', target: '1' } // Radial doesn't like cycles
        ]
    }

    it('should successfully layout using layered algorithm with real ELK', async () => {
        const result = await elkLayout(mockState, { algorithm: 'layered' })

        expect(result).toBeDefined()
        expect(Object.keys(result)).toHaveLength(3)
        expect(result['1'].x).toEqual(expect.any(Number))
        expect(result['1'].y).toEqual(expect.any(Number))
    })

    it('should successfully layout using force algorithm with real ELK', async () => {
        const result = await elkLayout(mockState, { algorithm: 'force' })

        expect(result).toBeDefined()
        expect(Object.keys(result)).toHaveLength(3)
    })

    // This test checks if Radial freezes or throws with real ELK
    it('should handle radial algorithm without freezing (integration)', async () => {
        // We set a timeout to ensure it doesn't hang indefinitely if it DOES freeze
        const result = await Promise.race([
            elkLayout(mockState, { algorithm: 'radial' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 2000))
        ])

        expect(result).toBeDefined()
    })

    it('should handle stress algorithm without freezing', async () => {
        const result = await Promise.race([
            elkLayout(mockState, { algorithm: 'stress' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 2000))
        ])
        expect(result).toBeDefined()
    })

    it('should handle box algorithm without freezing', async () => {
        const result = await Promise.race([
            elkLayout(mockState, { algorithm: 'box' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 2000))
        ])
        expect(result).toBeDefined()
    })

    it('should handle tree algorithm without freezing', async () => {
        const result = await Promise.race([
            elkLayout(mockState, { algorithm: 'tree' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 2000))
        ])
        expect(result).toBeDefined()
    })

    it('should handle mrtree algorithm without freezing', async () => {
        const result = await Promise.race([
            elkLayout(mockState, { algorithm: 'mrtree' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 2000))
        ])
        expect(result).toBeDefined()
    })

    // Test that slow algorithms have node limits to prevent browser freeze
    it('should reject radial algorithm with too many nodes', async () => {
        // Generate a graph with more nodes than the radial limit (20)
        const nodes: any[] = []
        const edges: any[] = []
        for (let i = 0; i < 25; i++) {
            nodes.push({ id: `n${i}`, type: 'box', label: `Node ${i}`, position: { x: 0, y: 0 }, data: {} })
            if (i > 0) {
                edges.push({ id: `e${i}`, source: `n${i - 1}`, target: `n${i}` })
            }
        }

        const largeState: TGraphState = { nodes: nodes as any, edges: edges as any }

        await expect(elkLayout(largeState, { algorithm: 'radial' }))
            .rejects
            .toThrow(/limited to 20 nodes/)
    })

    it('should reject stress algorithm with too many nodes', async () => {
        // Generate a graph with more nodes than the stress limit (30)
        const nodes: any[] = []
        const edges: any[] = []
        for (let i = 0; i < 35; i++) {
            nodes.push({ id: `n${i}`, type: 'box', label: `Node ${i}`, position: { x: 0, y: 0 }, data: {} })
            if (i > 0) {
                edges.push({ id: `e${i}`, source: `n${i - 1}`, target: `n${i}` })
            }
        }

        const largeState: TGraphState = { nodes: nodes as any, edges: edges as any }

        await expect(elkLayout(largeState, { algorithm: 'stress' }))
            .rejects
            .toThrow(/limited to 30 nodes/)
    })

    it('should allow radial algorithm with small number of nodes', async () => {
        // Small graph under the limit should work
        const result = await elkLayout(mockState, { algorithm: 'radial' })
        expect(result).toBeDefined()
        expect(Object.keys(result)).toHaveLength(3)
    })

    it('should allow layered algorithm with any number of nodes', async () => {
        // Layered has no limit
        const nodes: any[] = []
        const edges: any[] = []
        for (let i = 0; i < 100; i++) {
            nodes.push({ id: `n${i}`, type: 'box', label: `Node ${i}`, position: { x: 0, y: 0 }, data: {} })
            if (i > 0) {
                edges.push({ id: `e${i}`, source: `n${i - 1}`, target: `n${i}` })
            }
        }

        const largeState: TGraphState = { nodes: nodes as any, edges: edges as any }

        const result = await elkLayout(largeState, { algorithm: 'layered' })
        expect(result).toBeDefined()
        expect(Object.keys(result)).toHaveLength(100)
    })
})
