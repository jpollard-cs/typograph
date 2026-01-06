import { describe, it, expect } from 'vitest'

import { EdgeId } from '../../shared/EntityId'
import { Edge } from '../Edge'
import { GraphDocument } from '../GraphDocument'
import { Node } from '../Node'
import { Position } from '../Position'

describe('GraphDocument - Strongly Connected Components', () => {
  it('should find no SCCs in acyclic graph', () => {
    // A → B → C (no cycles)
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodeA = Node.create({
      type: 'test',
      label: 'A',
      position: Position.create(0, 0).getValue(),
    }).getValue()

    const nodeB = Node.create({
      type: 'test',
      label: 'B',
      position: Position.create(100, 0).getValue(),
    }).getValue()

    const nodeC = Node.create({
      type: 'test',
      label: 'C',
      position: Position.create(200, 0).getValue(),
    }).getValue()

    doc._applyNodeCreated(nodeA)
    doc._applyNodeCreated(nodeB)
    doc._applyNodeCreated(nodeC)

    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    const edgeBC = new Edge(EdgeId.create(), nodeB.id.toString(), nodeC.id.toString())

    doc._applyEdgeCreated(edgeAB)
    doc._applyEdgeCreated(edgeBC)

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(0) // No SCCs (all single nodes)
  })

  it('should find SCC in simple cycle', () => {
    // A → B → A (simple cycle)
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodeA = Node.create({
      type: 'test',
      label: 'A',
      position: Position.create(0, 0).getValue(),
    }).getValue()

    const nodeB = Node.create({
      type: 'test',
      label: 'B',
      position: Position.create(100, 0).getValue(),
    }).getValue()

    doc._applyNodeCreated(nodeA)
    doc._applyNodeCreated(nodeB)

    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    const edgeBA = new Edge(EdgeId.create(), nodeB.id.toString(), nodeA.id.toString())

    doc._applyEdgeCreated(edgeAB)
    doc._applyEdgeCreated(edgeBA)

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(1)
    expect(sccs[0]).toHaveLength(2)
    expect(sccs[0]).toContain(nodeA.id.toString())
    expect(sccs[0]).toContain(nodeB.id.toString())
  })

  it('should find multiple SCCs in complex graph', () => {
    // A → B → A (SCC 1)
    // B → C
    // C → D → C (SCC 2)
    // D → E
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodes = ['A', 'B', 'C', 'D', 'E'].map((label) =>
      Node.create({
        type: 'test',
        label,
        position: Position.create(0, 0).getValue(),
      }).getValue()
    )

    nodes.forEach((n) => doc._applyNodeCreated(n))

    const edges = [
      [0, 1], // A → B
      [1, 0], // B → A (SCC 1: A, B)
      [1, 2], // B → C
      [2, 3], // C → D
      [3, 2], // D → C (SCC 2: C, D)
      [3, 4], // D → E
    ].map(
      ([from, to]) => new Edge(EdgeId.create(), nodes[from].id.toString(), nodes[to].id.toString())
    )

    edges.forEach((e) => doc._applyEdgeCreated(e))

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(2)

    // Check SCC 1 (A, B)
    const scc1 = sccs.find((scc) => scc.includes(nodes[0].id.toString()))
    expect(scc1).toBeDefined()
    expect(scc1).toHaveLength(2)
    expect(scc1).toContain(nodes[0].id.toString())
    expect(scc1).toContain(nodes[1].id.toString())

    // Check SCC 2 (C, D)
    const scc2 = sccs.find((scc) => scc.includes(nodes[2].id.toString()))
    expect(scc2).toBeDefined()
    expect(scc2).toHaveLength(2)
    expect(scc2).toContain(nodes[2].id.toString())
    expect(scc2).toContain(nodes[3].id.toString())
  })

  it('should find SCC with self-loop', () => {
    // A → A (self-loop is an SCC)
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodeA = Node.create({
      type: 'test',
      label: 'A',
      position: Position.create(0, 0).getValue(),
    }).getValue()

    doc._applyNodeCreated(nodeA)

    const edgeAA = new Edge(EdgeId.create(), nodeA.id.toString(), nodeA.id.toString())

    doc._applyEdgeCreated(edgeAA)

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(1)
    expect(sccs[0]).toHaveLength(1)
    expect(sccs[0][0]).toBe(nodeA.id.toString())
  })

  it('should find large SCC in agent loop', () => {
    // LLM → Tool → Reflection → Memory → LLM (all mutually reachable)
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const labels = ['LLM', 'Tool', 'Reflection', 'Memory']
    const nodes = labels.map((label) =>
      Node.create({
        type: 'agent',
        label,
        position: Position.create(0, 0).getValue(),
      }).getValue()
    )

    nodes.forEach((n) => doc._applyNodeCreated(n))

    // Create cycle: 0 → 1 → 2 → 3 → 0
    for (let i = 0; i < nodes.length; i++) {
      const edge = new Edge(
        EdgeId.create(),
        nodes[i].id.toString(),
        nodes[(i + 1) % nodes.length].id.toString()
      )
      doc._applyEdgeCreated(edge)
    }

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(1)
    expect(sccs[0]).toHaveLength(4)
    labels.forEach((_, i) => {
      expect(sccs[0]).toContain(nodes[i].id.toString())
    })
  })

  it('should handle disconnected components correctly', () => {
    // A → B → A (SCC)
    // C → D (separate, no cycle)
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodes = ['A', 'B', 'C', 'D'].map((label) =>
      Node.create({
        type: 'test',
        label,
        position: Position.create(0, 0).getValue(),
      }).getValue()
    )

    nodes.forEach((n) => doc._applyNodeCreated(n))

    const edges = [
      [0, 1], // A → B
      [1, 0], // B → A (SCC)
      [2, 3], // C → D (no cycle)
    ].map(
      ([from, to]) => new Edge(EdgeId.create(), nodes[from].id.toString(), nodes[to].id.toString())
    )

    edges.forEach((e) => doc._applyEdgeCreated(e))

    const sccs = doc.stronglyConnectedComponents
    expect(sccs).toHaveLength(1) // Only A-B forms SCC
    expect(sccs[0]).toHaveLength(2)
    expect(sccs[0]).toContain(nodes[0].id.toString())
    expect(sccs[0]).toContain(nodes[1].id.toString())
  })
})
