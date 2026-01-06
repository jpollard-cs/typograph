import { describe, it, expect } from 'vitest'

import { NestingDepthValidator, wouldExceedNestingDepth } from '../validators/NestingDepthValidator'

import type { GraphState } from '../../collaboration/CollaborativeDocument'
import type { GraphConstraints } from '../ValidationService'

describe('NestingDepthValidator', () => {
  const createState = (
    nodes: Array<{ id: string; label: string; parentId?: string }>
  ): GraphState => ({
    nodes: new Map(
      nodes.map((n) => [
        n.id,
        {
          id: n.id,
          type: 'group',
          label: n.label,
          position: { x: 0, y: 0 },
          data: {},
          parentId: n.parentId,
        },
      ])
    ),
    edges: new Map(),
    meta: { title: 'Test', theme: 'light' },
  })

  describe('validate', () => {
    it('should return no errors when no max depth configured', () => {
      const constraints: GraphConstraints = { maxNestingDepth: undefined }
      const validator = new NestingDepthValidator(() => constraints)

      // Deep nesting
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'Level 1', parentId: 'root' },
        { id: 'L2', label: 'Level 2', parentId: 'L1' },
        { id: 'L3', label: 'Level 3', parentId: 'L2' },
        { id: 'L4', label: 'Level 4', parentId: 'L3' },
        { id: 'L5', label: 'Level 5', parentId: 'L4' },
      ])

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should return no errors when nesting is within limit', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 3 }
      const validator = new NestingDepthValidator(() => constraints)

      // Depth 2: root -> L1 -> L2
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'Level 1', parentId: 'root' },
        { id: 'L2', label: 'Level 2', parentId: 'L1' },
      ])

      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })

    it('should detect nesting that exceeds limit', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 2 }
      const validator = new NestingDepthValidator(() => constraints)

      // Depth 3: root -> L1 -> L2 -> L3 (exceeds max of 2)
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'Level 1', parentId: 'root' },
        { id: 'L2', label: 'Level 2', parentId: 'L1' },
        { id: 'L3', label: 'Level 3', parentId: 'L2' },
      ])

      const errors = validator.validate(state)
      expect(errors.length).toBeGreaterThan(0)
      expect(errors[0].code).toBe('MAX_NESTING_DEPTH_EXCEEDED')
    })

    it('should report all nodes exceeding limit', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 1 }
      const validator = new NestingDepthValidator(() => constraints)

      // L2 and L3 both exceed depth 1
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'Level 1', parentId: 'root' },
        { id: 'L2', label: 'Level 2', parentId: 'L1' },
        { id: 'L3', label: 'Level 3', parentId: 'L2' },
      ])

      const errors = validator.validate(state)
      // L2 is at depth 2, L3 is at depth 3 - both exceed max of 1
      expect(errors.length).toBe(2)
    })

    it('should include affected node ID in error', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 1 }
      const validator = new NestingDepthValidator(() => constraints)

      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'child', label: 'Child', parentId: 'root' },
        { id: 'grandchild', label: 'Grandchild', parentId: 'child' },
      ])

      const errors = validator.validate(state)
      const grandchildError = errors.find((e) => e.nodeIds?.includes('grandchild'))
      expect(grandchildError).toBeDefined()
    })

    it('should handle circular parent references gracefully', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 5 }
      const validator = new NestingDepthValidator(() => constraints)

      // Circular: A -> B -> A (broken parent chain)
      const state = createState([
        { id: 'A', label: 'A', parentId: 'B' },
        { id: 'B', label: 'B', parentId: 'A' },
      ])

      // Should not infinite loop, should complete validation
      const errors = validator.validate(state)
      // Exact behavior depends on implementation, but should not crash
      expect(errors).toBeDefined()
    })

    it('should handle missing parent references', () => {
      const constraints: GraphConstraints = { maxNestingDepth: 2 }
      const validator = new NestingDepthValidator(() => constraints)

      // Child references non-existent parent
      const state = createState([{ id: 'orphan', label: 'Orphan', parentId: 'non-existent' }])

      // Should not crash, orphan treated as root (depth 0)
      const errors = validator.validate(state)
      expect(errors).toHaveLength(0)
    })
  })

  describe('wouldExceedNestingDepth', () => {
    it('should return false when parent is root level', () => {
      const state = createState([{ id: 'root', label: 'Root' }])

      // Adding child to root: depth would be 1
      expect(wouldExceedNestingDepth(state, 'root', 3)).toBe(false)
    })

    it('should return true when adding would exceed depth', () => {
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'L1', parentId: 'root' },
        { id: 'L2', label: 'L2', parentId: 'L1' },
      ])

      // L2 is at depth 2, adding child would be depth 3
      expect(wouldExceedNestingDepth(state, 'L2', 2)).toBe(true)
      expect(wouldExceedNestingDepth(state, 'L2', 3)).toBe(false)
    })

    it('should return false when at exact limit', () => {
      const state = createState([
        { id: 'root', label: 'Root' },
        { id: 'L1', label: 'L1', parentId: 'root' },
      ])

      // L1 is at depth 1, adding child would be depth 2 (exactly at limit)
      expect(wouldExceedNestingDepth(state, 'L1', 2)).toBe(false)
    })
  })
})
