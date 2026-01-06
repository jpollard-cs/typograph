import { describe, it, expect } from 'vitest'

import { Node } from '../../modules/diagram/domain/models/Node'
import {
  wouldCreateContainmentCycle,
  getAncestors,
  getDescendants,
  getSubtree,
  getRootNodes,
  getChildren,
  getNodeDepth,
  detectContainmentCycles,
  isAncestorOf,
  findLowestCommonAncestor,
} from '../dagUtils'

// Helper to create test nodes
function createNode(id: string, parentId?: string): Node {
  return {
    id,
    type: parentId ? 'box' : 'group',
    label: `Node ${id}`,
    position: { x: 0, y: 0 },
    parentId,
    data: {
      description: '',
      expanded: false,
    },
  } as unknown as Node
}

describe('dagUtils', () => {
  describe('wouldCreateContainmentCycle', () => {
    it('detects direct cycle (A -> B -> A)', () => {
      const nodes = [createNode('A', 'B'), createNode('B')]

      expect(wouldCreateContainmentCycle('B', 'A', nodes)).toBe(true)
    })

    it('detects indirect cycle (A -> B -> C -> A)', () => {
      const nodes = [createNode('A', 'B'), createNode('B', 'C'), createNode('C')]

      expect(wouldCreateContainmentCycle('C', 'A', nodes)).toBe(true)
    })

    it('allows valid parent-child relationship', () => {
      const nodes = [createNode('A'), createNode('B'), createNode('C')]

      expect(wouldCreateContainmentCycle('A', 'B', nodes)).toBe(false)
    })

    it('allows sibling relationship', () => {
      const nodes = [createNode('A', 'parent'), createNode('B', 'parent'), createNode('parent')]

      expect(wouldCreateContainmentCycle('A', 'B', nodes)).toBe(false)
    })

    it('handles self-reference', () => {
      const nodes = [createNode('A')]

      expect(wouldCreateContainmentCycle('A', 'A', nodes)).toBe(true)
    })
  })

  describe('getAncestors', () => {
    it('returns empty array for root node', () => {
      const nodes = [createNode('root')]

      expect(getAncestors('root', nodes)).toEqual([])
    })

    it('returns single parent', () => {
      const nodes = [createNode('child', 'parent'), createNode('parent')]

      expect(getAncestors('child', nodes)).toEqual(['parent'])
    })

    it('returns full ancestor chain', () => {
      const nodes = [
        createNode('node', 'parent'),
        createNode('parent', 'grandparent'),
        createNode('grandparent'),
      ]

      expect(getAncestors('node', nodes)).toEqual(['parent', 'grandparent'])
    })
  })

  describe('getDescendants', () => {
    it('returns empty array for leaf node', () => {
      const nodes = [createNode('leaf')]

      expect(getDescendants('leaf', nodes)).toEqual([])
    })

    it('returns direct children', () => {
      const nodes = [
        createNode('parent'),
        createNode('child1', 'parent'),
        createNode('child2', 'parent'),
      ]

      const descendants = getDescendants('parent', nodes)
      expect(descendants).toHaveLength(2)
      expect(descendants.map((n) => n.id)).toContain('child1')
      expect(descendants.map((n) => n.id)).toContain('child2')
    })

    it('returns all descendants recursively', () => {
      const nodes = [
        createNode('root'),
        createNode('child', 'root'),
        createNode('grandchild', 'child'),
        createNode('greatgrandchild', 'grandchild'),
      ]

      const descendants = getDescendants('root', nodes)
      expect(descendants).toHaveLength(3)
      expect(descendants.map((n) => n.id)).toContain('child')
      expect(descendants.map((n) => n.id)).toContain('grandchild')
      expect(descendants.map((n) => n.id)).toContain('greatgrandchild')
    })
  })

  describe('getSubtree', () => {
    it('includes root node', () => {
      const nodes = [createNode('root'), createNode('child', 'root')]

      const subtree = getSubtree('root', nodes)
      expect(subtree).toHaveLength(2)
      expect(subtree[0].id).toBe('root')
    })

    it('returns only node if it has no children', () => {
      const nodes = [createNode('leaf')]

      const subtree = getSubtree('leaf', nodes)
      expect(subtree).toHaveLength(1)
      expect(subtree[0].id).toBe('leaf')
    })
  })

  describe('getRootNodes', () => {
    it('returns all nodes with no parent', () => {
      const nodes = [createNode('root1'), createNode('root2'), createNode('child', 'root1')]

      const roots = getRootNodes(nodes)
      expect(roots).toHaveLength(2)
      expect(roots.map((n) => n.id)).toContain('root1')
      expect(roots.map((n) => n.id)).toContain('root2')
    })
  })

  describe('getChildren', () => {
    it('returns only direct children', () => {
      const nodes = [
        createNode('parent'),
        createNode('child1', 'parent'),
        createNode('child2', 'parent'),
        createNode('grandchild', 'child1'),
      ]

      const children = getChildren('parent', nodes)
      expect(children).toHaveLength(2)
      expect(children.map((n) => n.id)).toContain('child1')
      expect(children.map((n) => n.id)).toContain('child2')
      expect(children.map((n) => n.id)).not.toContain('grandchild')
    })
  })

  describe('getNodeDepth', () => {
    it('returns 0 for root nodes', () => {
      const nodes = [createNode('root')]

      expect(getNodeDepth('root', nodes)).toBe(0)
    })

    it('returns correct depth for nested nodes', () => {
      const nodes = [
        createNode('root'),
        createNode('child', 'root'),
        createNode('grandchild', 'child'),
      ]

      expect(getNodeDepth('root', nodes)).toBe(0)
      expect(getNodeDepth('child', nodes)).toBe(1)
      expect(getNodeDepth('grandchild', nodes)).toBe(2)
    })
  })

  describe('detectContainmentCycles', () => {
    it('detects no cycles in valid tree', () => {
      const nodes = [createNode('root'), createNode('child1', 'root'), createNode('child2', 'root')]

      expect(detectContainmentCycles(nodes)).toEqual([])
    })

    // Note: In practice, cycles shouldn't exist if validation is working
    // But this test verifies the detection logic
  })

  describe('isAncestorOf', () => {
    it('returns true for direct parent', () => {
      const nodes = [createNode('parent'), createNode('child', 'parent')]

      expect(isAncestorOf('parent', 'child', nodes)).toBe(true)
    })

    it('returns true for indirect ancestor', () => {
      const nodes = [
        createNode('grandparent'),
        createNode('parent', 'grandparent'),
        createNode('child', 'parent'),
      ]

      expect(isAncestorOf('grandparent', 'child', nodes)).toBe(true)
    })

    it('returns false for non-ancestor', () => {
      const nodes = [createNode('A'), createNode('B')]

      expect(isAncestorOf('A', 'B', nodes)).toBe(false)
    })
  })

  describe('findLowestCommonAncestor', () => {
    it('returns parent for siblings', () => {
      const nodes = [
        createNode('parent'),
        createNode('child1', 'parent'),
        createNode('child2', 'parent'),
      ]

      expect(findLowestCommonAncestor('child1', 'child2', nodes)).toBe('parent')
    })

    it('returns grandparent for cousins', () => {
      const nodes = [
        createNode('grandparent'),
        createNode('parent1', 'grandparent'),
        createNode('parent2', 'grandparent'),
        createNode('child1', 'parent1'),
        createNode('child2', 'parent2'),
      ]

      expect(findLowestCommonAncestor('child1', 'child2', nodes)).toBe('grandparent')
    })

    it('returns null for unrelated nodes', () => {
      const nodes = [createNode('A'), createNode('B')]

      expect(findLowestCommonAncestor('A', 'B', nodes)).toBeNull()
    })

    it('returns ancestor when one node is ancestor of other', () => {
      const nodes = [
        createNode('grandparent'),
        createNode('parent', 'grandparent'),
        createNode('child', 'parent'),
      ]

      expect(findLowestCommonAncestor('grandparent', 'child', nodes)).toBe('grandparent')
    })
  })
})
