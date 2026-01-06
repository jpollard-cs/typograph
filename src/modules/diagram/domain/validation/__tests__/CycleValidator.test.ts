import { describe, it, expect } from 'vitest'

import { CycleValidator, wouldCreateCycle } from '../validators/CycleValidator'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphConstraints } from '../ValidationService'

describe('CycleValidator', () => {
  const createState = (
    nodes: Array<{ id: string; label: string }>,
    edges: Array<{ id: string; source: string; target: string }>
  ): GraphState => ({
    nodes: new Map(
      nodes.map((n) => [
        n.id,
        { id: n.id, type: 'service', label: n.label, position: { x: 0, y: 0 }, data: {} },
      ])
    ),
    edges: new Map(edges.map((e) => [e.id, e])),
    meta: { title: 'Test', theme: 'light' },
  })

  describe('validate', () => {
    it('should return no errors when cycles are allowed', () => {
      const constraints: GraphConstraints = { allowCycles: true }
      const validator = new CycleValidator(() => constraints)

      // Create a cycle: A -> B -> C -> A
      const state = createState(
        [
          { id: 'A', label: 'Node A' },
          { id: 'B', label: 'Node B' },
          { id: 'C', label: 'Node C' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'B', target: 'C' },
          { id: 'e3', source: 'C', target: 'A' },
        ]
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should detect cycles when allowCycles is false', () => {
      const constraints: GraphConstraints = { allowCycles: false }
      const validator = new CycleValidator(() => constraints)

      // Create a cycle: A -> B -> C -> A
      const state = createState(
        [
          { id: 'A', label: 'Node A' },
          { id: 'B', label: 'Node B' },
          { id: 'C', label: 'Node C' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'B', target: 'C' },
          { id: 'e3', source: 'C', target: 'A' },
        ]
      )

      const errors = validator.validate(state)
      expect(errors.length).toBeGreaterThan(0)
      expect(errors[0].code).toBe('CYCLE_DETECTED')
    })

    it('should return no errors for acyclic graph', () => {
      const constraints: GraphConstraints = { allowCycles: false }
      const validator = new CycleValidator(() => constraints)

      // Linear: A -> B -> C (no cycle)
      const state = createState(
        [
          { id: 'A', label: 'Node A' },
          { id: 'B', label: 'Node B' },
          { id: 'C', label: 'Node C' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'B', target: 'C' },
        ]
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should detect self-loop as cycle', () => {
      const constraints: GraphConstraints = { allowCycles: false }
      const validator = new CycleValidator(() => constraints)

      // Self-loop: A -> A
      const state = createState(
        [{ id: 'A', label: 'Node A' }],
        [{ id: 'e1', source: 'A', target: 'A' }]
      )

      const errors = validator.validate(state)
      expect(errors.length).toBeGreaterThan(0)
      expect(errors[0].code).toBe('CYCLE_DETECTED')
    })

    it('should include affected node IDs in error', () => {
      const constraints: GraphConstraints = { allowCycles: false }
      const validator = new CycleValidator(() => constraints)

      const state = createState(
        [
          { id: 'A', label: 'Node A' },
          { id: 'B', label: 'Node B' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'B', target: 'A' },
        ]
      )

      const errors = validator.validate(state)
      expect(errors[0].nodeIds).toBeDefined()
      expect(errors[0].nodeIds?.length).toBeGreaterThan(0)
    })

    it('should limit number of cycles reported', () => {
      const constraints: GraphConstraints = { allowCycles: false }
      const validator = new CycleValidator(() => constraints)

      // Create many small cycles
      const nodes = []
      const edges = []
      for (let i = 0; i < 20; i++) {
        nodes.push({ id: `n${i}`, label: `Node ${i}` })
        edges.push({ id: `e${i}`, source: `n${i}`, target: `n${i}` }) // Self-loops
      }

      const state = createState(nodes, edges)
      const errors = validator.validate(state)

      // Should be limited (validator limits to 5)
      expect(errors.length).toBeLessThanOrEqual(5)
    })
  })

  describe('wouldCreateCycle', () => {
    it('should return true for self-loop', () => {
      const state = createState([{ id: 'A', label: 'A' }], [])

      expect(wouldCreateCycle(state, 'A', 'A')).toBe(true)
    })

    it('should return true if edge would complete a cycle', () => {
      // A -> B -> C, adding C -> A would create cycle
      const state = createState(
        [
          { id: 'A', label: 'A' },
          { id: 'B', label: 'B' },
          { id: 'C', label: 'C' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'B', target: 'C' },
        ]
      )

      expect(wouldCreateCycle(state, 'C', 'A')).toBe(true)
    })

    it('should return false if edge would not create cycle', () => {
      // A -> B, adding A -> C would not create cycle
      const state = createState(
        [
          { id: 'A', label: 'A' },
          { id: 'B', label: 'B' },
          { id: 'C', label: 'C' },
        ],
        [{ id: 'e1', source: 'A', target: 'B' }]
      )

      expect(wouldCreateCycle(state, 'A', 'C')).toBe(false)
    })

    it('should return false for disconnected components', () => {
      // A -> B and C -> D (disconnected), adding B -> C would not create cycle
      const state = createState(
        [
          { id: 'A', label: 'A' },
          { id: 'B', label: 'B' },
          { id: 'C', label: 'C' },
          { id: 'D', label: 'D' },
        ],
        [
          { id: 'e1', source: 'A', target: 'B' },
          { id: 'e2', source: 'C', target: 'D' },
        ]
      )

      expect(wouldCreateCycle(state, 'B', 'C')).toBe(false)
    })
  })
})
