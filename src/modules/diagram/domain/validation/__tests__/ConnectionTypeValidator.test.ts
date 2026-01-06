import { describe, it, expect } from 'vitest'

import { ConnectionTypeValidator, isConnectionAllowed } from '../validators/ConnectionTypeValidator'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphConstraints } from '../ValidationService'

describe('ConnectionTypeValidator', () => {
  const createState = (
    nodes: Array<{ id: string; type: string; label: string }>,
    edges: Array<{ id: string; source: string; target: string }>
  ): GraphState => ({
    nodes: new Map(
      nodes.map((n) => [
        n.id,
        { id: n.id, type: n.type, label: n.label, position: { x: 0, y: 0 }, data: {} },
      ])
    ),
    edges: new Map(edges.map((e) => [e.id, e])),
    meta: { title: 'Test', theme: 'light' },
  })

  describe('validate', () => {
    it('should return no errors when no connection restrictions', () => {
      const constraints: GraphConstraints = { allowedConnections: [] }
      const validator = new ConnectionTypeValidator(() => constraints)

      const state = createState(
        [
          { id: 'n1', type: 'agent', label: 'Agent' },
          { id: 'n2', type: 'tool', label: 'Tool' },
        ],
        [{ id: 'e1', source: 'n1', target: 'n2' }]
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should return no errors for valid connections', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [
          { sourceType: 'agent', targetType: 'tool' },
          { sourceType: 'agent', targetType: 'agent' },
        ],
      }
      const validator = new ConnectionTypeValidator(() => constraints)

      const state = createState(
        [
          { id: 'n1', type: 'agent', label: 'Agent 1' },
          { id: 'n2', type: 'tool', label: 'Tool' },
          { id: 'n3', type: 'agent', label: 'Agent 2' },
        ],
        [
          { id: 'e1', source: 'n1', target: 'n2' }, // agent -> tool (allowed)
          { id: 'e2', source: 'n1', target: 'n3' }, // agent -> agent (allowed)
        ]
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should detect invalid connections', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [{ sourceType: 'agent', targetType: 'tool' }],
      }
      const validator = new ConnectionTypeValidator(() => constraints)

      const state = createState(
        [
          { id: 'n1', type: 'tool', label: 'Tool' },
          { id: 'n2', type: 'agent', label: 'Agent' },
        ],
        [{ id: 'e1', source: 'n1', target: 'n2' }] // tool -> agent (NOT allowed)
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(1)
      expect(errors[0].code).toBe('INVALID_CONNECTION_TYPE')
    })

    it('should include affected nodes and edges in error', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [{ sourceType: 'agent', targetType: 'tool' }],
      }
      const validator = new ConnectionTypeValidator(() => constraints)

      const state = createState(
        [
          { id: 'n1', type: 'tool', label: 'Tool' },
          { id: 'n2', type: 'agent', label: 'Agent' },
        ],
        [{ id: 'e1', source: 'n1', target: 'n2' }]
      )

      const errors = validator.validate(state)
      expect(errors[0].nodeIds).toContain('n1')
      expect(errors[0].nodeIds).toContain('n2')
      expect(errors[0].edgeIds).toContain('e1')
    })

    it('should report multiple invalid connections', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [{ sourceType: 'agent', targetType: 'tool' }],
      }
      const validator = new ConnectionTypeValidator(() => constraints)

      const state = createState(
        [
          { id: 'n1', type: 'tool', label: 'Tool 1' },
          { id: 'n2', type: 'tool', label: 'Tool 2' },
          { id: 'n3', type: 'agent', label: 'Agent' },
        ],
        [
          { id: 'e1', source: 'n1', target: 'n2' }, // tool -> tool (invalid)
          { id: 'e2', source: 'n2', target: 'n3' }, // tool -> agent (invalid)
        ]
      )

      const errors = validator.validate(state)
      expect(errors).toHaveLength(2)
    })

    it('should handle dangling edges gracefully', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [{ sourceType: 'agent', targetType: 'tool' }],
      }
      const validator = new ConnectionTypeValidator(() => constraints)

      // Edge references non-existent node
      const state = createState(
        [{ id: 'n1', type: 'agent', label: 'Agent' }],
        [{ id: 'e1', source: 'n1', target: 'non-existent' }]
      )

      // Should not throw, just skip
      const errors = validator.validate(state)
      expect(errors).toHaveLength(0) // Dangling edge is ignored
    })
  })

  describe('isConnectionAllowed', () => {
    it('should return true when no restrictions', () => {
      const constraints: GraphConstraints = { allowedConnections: [] }
      expect(isConnectionAllowed(constraints, 'anything', 'anything')).toBe(true)
    })

    it('should return true when undefined restrictions', () => {
      const constraints: GraphConstraints = {}
      expect(isConnectionAllowed(constraints, 'anything', 'anything')).toBe(true)
    })

    it('should return true for allowed connection', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [
          { sourceType: 'agent', targetType: 'tool' },
          { sourceType: 'service', targetType: 'queue' },
        ],
      }

      expect(isConnectionAllowed(constraints, 'agent', 'tool')).toBe(true)
      expect(isConnectionAllowed(constraints, 'service', 'queue')).toBe(true)
    })

    it('should return false for disallowed connection', () => {
      const constraints: GraphConstraints = {
        allowedConnections: [{ sourceType: 'agent', targetType: 'tool' }],
      }

      expect(isConnectionAllowed(constraints, 'tool', 'agent')).toBe(false)
      expect(isConnectionAllowed(constraints, 'agent', 'agent')).toBe(false)
    })
  })
})
