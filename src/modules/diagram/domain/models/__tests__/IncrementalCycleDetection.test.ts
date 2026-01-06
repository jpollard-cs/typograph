import { describe, it, expect } from 'vitest'

import { EdgeId } from '../../shared/EntityId'
import { Edge } from '../Edge'
import { GraphDocument } from '../GraphDocument'
import { Node } from '../Node'
import { Position } from '../Position'

describe('GraphDocument - Incremental Cycle Detection', () => {
  it('should cache isAcyclic result', () => {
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

    // Add edge A → B (acyclic)
    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    doc._applyEdgeCreated(edgeAB)

    // First call - computes and caches
    const result1 = doc.isAcyclic
    expect(result1).toBe(true)

    // Second call - should use cache (same structure version)
    const result2 = doc.isAcyclic
    expect(result2).toBe(true)
    expect(result2).toBe(result1) // Same result
  })

  it('should invalidate cache when edge is added', () => {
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

    // Initially acyclic (no edges)
    expect(doc.isAcyclic).toBe(true)

    // Add edge A → B (still acyclic)
    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    doc._applyEdgeCreated(edgeAB)
    expect(doc.isAcyclic).toBe(true)

    // Add edge B → A (creates cycle!)
    const edgeBA = new Edge(EdgeId.create(), nodeB.id.toString(), nodeA.id.toString())
    doc._applyEdgeCreated(edgeBA)
    expect(doc.isAcyclic).toBe(false) // Now cyclic
  })

  it('should keep cache valid when removing edge from acyclic graph', () => {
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

    // Create A → B → C (acyclic)
    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    const edgeBC = new Edge(EdgeId.create(), nodeB.id.toString(), nodeC.id.toString())

    doc._applyEdgeCreated(edgeAB)
    doc._applyEdgeCreated(edgeBC)

    // Verify acyclic
    expect(doc.isAcyclic).toBe(true)

    // Remove an edge - should stay acyclic without recomputing
    doc._applyEdgeRemoved(edgeBC.id.toString())

    // Still acyclic, cache should be valid
    expect(doc.isAcyclic).toBe(true)
  })

  it('should invalidate cache when removing edge from cyclic graph', () => {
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

    // Create cycle: A → B → A
    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    const edgeBA = new Edge(EdgeId.create(), nodeB.id.toString(), nodeA.id.toString())

    doc._applyEdgeCreated(edgeAB)
    doc._applyEdgeCreated(edgeBA)

    // Verify cyclic
    expect(doc.isAcyclic).toBe(false)

    // Remove one edge to break cycle
    doc._applyEdgeRemoved(edgeBA.id.toString())

    // Should recompute and find it's now acyclic
    expect(doc.isAcyclic).toBe(true)
  })

  it('should use wouldCreateCycle for incremental validation', () => {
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

    // Add A → B → C
    const edgeAB = new Edge(EdgeId.create(), nodeA.id.toString(), nodeB.id.toString())
    const edgeBC = new Edge(EdgeId.create(), nodeB.id.toString(), nodeC.id.toString())

    doc._applyEdgeCreated(edgeAB)
    doc._applyEdgeCreated(edgeBC)

    // Check if C → A would create cycle (yes!)
    expect(doc.wouldCreateCycle(nodeC.id.toString(), nodeA.id.toString())).toBe(true)

    // Check if A → C would create cycle (no, A can already reach C)
    expect(doc.wouldCreateCycle(nodeA.id.toString(), nodeC.id.toString())).toBe(false)
  })

  it('should detect self-loop would create cycle', () => {
    const doc = GraphDocument.create({ title: 'Test' }).getValue()

    const nodeA = Node.create({
      type: 'test',
      label: 'A',
      position: Position.create(0, 0).getValue(),
    }).getValue()

    doc._applyNodeCreated(nodeA)

    // Self-loop always creates a cycle
    expect(doc.wouldCreateCycle(nodeA.id.toString(), nodeA.id.toString())).toBe(true)
  })
})
