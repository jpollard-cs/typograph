import {
  getUpstreamNodes,
  getDownstreamNodes,
  getVisibleGroups,
  isDAG,
  computeLineageVisibility,
  LineageEdge,
  LineageNode,
} from '../lineageUtils'

describe('lineageUtils', () => {
  describe('getUpstreamNodes', () => {
    it('returns empty set for node with no incoming edges', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
      ]
      const result = getUpstreamNodes('A', edges)
      expect(result.size).toBe(0)
    })

    it('returns correct ancestors for a simple chain', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
        { id: 'e3', source: 'C', target: 'D' },
      ]
      const result = getUpstreamNodes('D', edges)
      expect(result).toEqual(new Set(['A', 'B', 'C']))
    })

    it('handles diamond dependencies', () => {
      // A -> B -> D
      // A -> C -> D
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'A', target: 'C' },
        { id: 'e3', source: 'B', target: 'D' },
        { id: 'e4', source: 'C', target: 'D' },
      ]
      const result = getUpstreamNodes('D', edges)
      expect(result).toEqual(new Set(['A', 'B', 'C']))
    })

    it('handles multiple roots', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'C' },
        { id: 'e2', source: 'B', target: 'C' },
      ]
      const result = getUpstreamNodes('C', edges)
      expect(result).toEqual(new Set(['A', 'B']))
    })
  })

  describe('getDownstreamNodes', () => {
    it('returns empty set for node with no outgoing edges', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
      ]
      const result = getDownstreamNodes('C', edges)
      expect(result.size).toBe(0)
    })

    it('returns correct descendants for a simple chain', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
        { id: 'e3', source: 'C', target: 'D' },
      ]
      const result = getDownstreamNodes('A', edges)
      expect(result).toEqual(new Set(['B', 'C', 'D']))
    })

    it('handles branching dependencies', () => {
      // A -> B, A -> C, B -> D, C -> D
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'A', target: 'C' },
        { id: 'e3', source: 'B', target: 'D' },
        { id: 'e4', source: 'C', target: 'D' },
      ]
      const result = getDownstreamNodes('A', edges)
      expect(result).toEqual(new Set(['B', 'C', 'D']))
    })
  })

  describe('getVisibleGroups', () => {
    it('returns empty set when no visible nodes', () => {
      const nodes: LineageNode[] = [{ id: 'group1' }, { id: 'A', parentId: 'group1' }]
      const result = getVisibleGroups(new Set(), nodes)
      expect(result.size).toBe(0)
    })

    it('returns parent groups for visible nodes', () => {
      const nodes: LineageNode[] = [
        { id: 'group1' },
        { id: 'A', parentId: 'group1' },
        { id: 'B', parentId: 'group1' },
        { id: 'C' },
      ]
      const result = getVisibleGroups(new Set(['A']), nodes)
      expect(result).toEqual(new Set(['group1']))
    })

    it('handles nested groups transitively', () => {
      const nodes: LineageNode[] = [
        { id: 'outerGroup' },
        { id: 'innerGroup', parentId: 'outerGroup' },
        { id: 'A', parentId: 'innerGroup' },
      ]
      const result = getVisibleGroups(new Set(['A']), nodes)
      expect(result).toEqual(new Set(['innerGroup', 'outerGroup']))
    })

    it('combines groups from multiple visible nodes', () => {
      const nodes: LineageNode[] = [
        { id: 'group1' },
        { id: 'group2' },
        { id: 'A', parentId: 'group1' },
        { id: 'B', parentId: 'group2' },
      ]
      const result = getVisibleGroups(new Set(['A', 'B']), nodes)
      expect(result).toEqual(new Set(['group1', 'group2']))
    })
  })

  describe('isDAG', () => {
    it('returns true for empty graph', () => {
      expect(isDAG([])).toBe(true)
    })

    it('returns true for acyclic graph', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
        { id: 'e3', source: 'A', target: 'C' },
      ]
      expect(isDAG(edges)).toBe(true)
    })

    it('returns false for self-loop', () => {
      const edges: LineageEdge[] = [{ id: 'e1', source: 'A', target: 'A' }]
      expect(isDAG(edges)).toBe(false)
    })

    it('returns false for simple cycle', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'A' },
      ]
      expect(isDAG(edges)).toBe(false)
    })

    it('returns false for longer cycle', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
        { id: 'e3', source: 'C', target: 'A' },
      ]
      expect(isDAG(edges)).toBe(false)
    })

    it('returns false for bidirectional edge (creates implicit cycle)', () => {
      const edges: LineageEdge[] = [{ id: 'e1', source: 'A', target: 'B', arrowDirection: 'both' }]
      // Bidirectional = A->B and B->A, which is a cycle
      expect(isDAG(edges)).toBe(false)
    })

    it('returns true for unidirectional edge with explicit arrowDirection', () => {
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B', arrowDirection: 'to-target' },
      ]
      expect(isDAG(edges)).toBe(true)
    })
  })

  describe('computeLineageVisibility', () => {
    it('includes the target node in visible set', () => {
      const nodes: LineageNode[] = [{ id: 'A' }, { id: 'B' }, { id: 'C' }]
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
      ]

      const result = computeLineageVisibility('B', 'upstream', nodes, edges)
      expect(result.lineageNodeIds.has('B')).toBe(true)
      expect(result.visibleNodeIds.has('B')).toBe(true)
    })

    it('computes upstream visibility correctly', () => {
      const nodes: LineageNode[] = [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }]
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
        { id: 'e3', source: 'D', target: 'C' }, // D is also upstream of C
      ]

      const result = computeLineageVisibility('C', 'upstream', nodes, edges)
      expect(result.lineageNodeIds).toEqual(new Set(['A', 'B', 'C', 'D']))
    })

    it('computes downstream visibility correctly', () => {
      const nodes: LineageNode[] = [{ id: 'A' }, { id: 'B' }, { id: 'C' }]
      const edges: LineageEdge[] = [
        { id: 'e1', source: 'A', target: 'B' },
        { id: 'e2', source: 'B', target: 'C' },
      ]

      const result = computeLineageVisibility('A', 'downstream', nodes, edges)
      expect(result.lineageNodeIds).toEqual(new Set(['A', 'B', 'C']))
    })

    it('includes containing groups in visible set', () => {
      const nodes: LineageNode[] = [
        { id: 'group1' },
        { id: 'A', parentId: 'group1' },
        { id: 'B', parentId: 'group1' },
        { id: 'C' },
      ]
      const edges: LineageEdge[] = [{ id: 'e1', source: 'A', target: 'C' }]

      const result = computeLineageVisibility('C', 'upstream', nodes, edges)
      // A is upstream, A is in group1, so group1 should be visible
      expect(result.visibleNodeIds.has('group1')).toBe(true)
      expect(result.lineageNodeIds.has('group1')).toBe(false) // Groups are not lineage nodes
    })
  })
})
