import { describe, it, expect } from 'vitest';
import { GraphDocument } from '../GraphDocument';
import { Node } from '../Node';
import { Position } from '../Position';
import { NodeId, EdgeId } from '../../shared/EntityId';
import { Edge } from '../Edge';

describe('GraphDocument Aggregate', () => {
    it('should create a valid document', () => {
        const docResult = GraphDocument.create({ title: 'My Graph' });
        expect(docResult.isSuccess()).toBe(true);
        const doc = docResult.getValue();
        expect(doc.title).toBe('My Graph');
        expect(doc.id).toBeDefined();
        expect(doc.nodes.length).toBe(0);
    });

    it('should fail with empty title', () => {
        const res = GraphDocument.create({ title: '   ' });
        expect(res.isFailure()).toBe(true);
    });

    it('should add a node', () => {
        const doc = GraphDocument.create({ title: 'Test' }).getValue();
        const node = Node.create({
            id: 'n1',
            type: 'default',
            label: 'Node 1',
            position: Position.create(0, 0).getValue()
        }).getValue();

        const res = doc.addNode(node);
        expect(res.isSuccess()).toBe(true);
        expect(doc.nodes.length).toBe(1);
        expect(doc.events.length).toBeGreaterThan(0);
        expect(doc.events[0].type).toBe('NodeCreated');
    });

    it('should not add duplicate node', () => {
        const doc = GraphDocument.create({ title: 'Test' }).getValue();
        const node = Node.create({
            id: 'n1',
            type: 'default',
            label: 'Node 1',
            position: Position.create(0, 0).getValue()
        }).getValue();

        doc.addNode(node);
        const res = doc.addNode(node);
        expect(res.isFailure()).toBe(true);
    });

    it('should remove a node', () => {
        const doc = GraphDocument.create({ title: 'Test' }).getValue();
        const node = Node.create({
            id: 'n1',
            type: 'default',
            label: 'Node 1',
            position: Position.create(0, 0).getValue()
        }).getValue();
        doc.addNode(node);

        const res = doc.removeNode(node.id);
        expect(res.isSuccess()).toBe(true);
        expect(doc.nodes.length).toBe(0);
        // events: add_node, remove_node
        expect(doc.events.length).toBe(2); // remove_node is now atomic transaction or single event?
        // In verify: removeNode commits [EdgeRemoved..., NodeRemoved]. 
        // If it was just NodeRemoved:
        const lastEvent = doc.events[doc.events.length - 1];
        if (lastEvent.type === 'TransactionCommitted') {
            expect(lastEvent.events.some(e => e.type === 'NodeRemoved')).toBe(true);
        } else {
            expect(lastEvent.type).toBe('NodeRemoved');
        }
    });
    describe('Undo/Redo', () => {
        it('should restore initial state from snapshot on undo', () => {
            // Arrange: Restore a doc with 1 initial node
            const initialNode = Node.create({
                id: 'n_initial',
                type: 'default',
                label: 'Initial Node',
                position: Position.create(100, 100).getValue()
            }).getValue();

            const docResult = GraphDocument.restore({
                id: 'g1',
                title: 'Existing Graph',
                nodes: [initialNode],
                edges: [],
                events: [],
                cursor: 0
            });
            expect(docResult.isSuccess()).toBe(true);
            const doc = docResult.getValue();

            // Verify initial state
            expect(doc.nodes.length).toBe(1);

            // Act: Add a new node
            const newNode = Node.create({
                id: 'n_new',
                type: 'default',
                label: 'New Node',
                position: Position.create(200, 200).getValue()
            }).getValue();

            const addRes = doc.addNode(newNode);
            expect(addRes.isSuccess()).toBe(true);
            expect(doc.nodes.length).toBe(2);

            // Act: Undo
            const undoRes = doc.undo();
            expect(undoRes.isSuccess()).toBe(true);

            // Assert: Should revert to 1 node (the initial one)
            // BEFORE FIX: This would fail because rebuildState cleared nodes and events list was empty regarding n_initial
            expect(doc.nodes.length).toBe(1);
            expect(doc.nodes[0].id.equals(initialNode.id)).toBe(true);
        });

        it('should redo correctly after undo', () => {
            const doc = GraphDocument.create({ title: 'UndoRedo' }).getValue();
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();

            doc.addNode(node);
            expect(doc.nodes.length).toBe(1);

            doc.undo();
            expect(doc.nodes.length).toBe(0);

            doc.redo();
            expect(doc.nodes.length).toBe(1);
        });
    });

    describe('Error handling with specific domain errors', () => {
        it('should return edgeAlreadyExists error when adding duplicate edge', () => {
            const doc = GraphDocument.create({ title: 'Test' }).getValue();
            const node1 = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();
            const node2 = Node.create({
                id: 'n2',
                type: 'default',
                label: 'Node 2',
                position: Position.create(100, 100).getValue()
            }).getValue();

            doc.addNode(node1);
            doc.addNode(node2);

            const edgeId = EdgeId.fromString('e1').getValue();
            const edge = new Edge(edgeId, 'n1', 'n2', 'edge');

            const res1 = doc.addEdge(edge);
            expect(res1.isSuccess()).toBe(true);

            const res2 = doc.addEdge(edge);
            expect(res2.isFailure()).toBe(true);
            const error = res2.getError();
            expect(error.type).toBe('conflict/edge-already-exists');
            if (error.type === 'conflict/edge-already-exists') {
                expect(error.edgeId).toBe('e1');
            }
        });

        it('should return invalidFormat error when restoring with empty graph id', () => {
            const res = GraphDocument.restore({
                id: '',
                title: 'Test',
                nodes: [],
                edges: [],
                events: [],
                cursor: 0
            });
            expect(res.isFailure()).toBe(true);
            const error = res.getError();
            expect(error.type).toBe('validation/invalid-format');
            if (error.type === 'validation/invalid-format') {
                expect(error.field).toBe('GraphId');
            }
        });

        it('should return invalidFormat error when moving node to invalid position', () => {
            const doc = GraphDocument.create({ title: 'Test' }).getValue();
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();

            doc.addNode(node);

            const res = doc.moveNode(node.id, { x: Infinity, y: 0 });
            expect(res.isFailure()).toBe(true);
            const error = res.getError();
            expect(error.type).toBe('validation/invalid-format');
            if (error.type === 'validation/invalid-format') {
                expect(error.field).toBe('coordinates');
            }
        });

        it('should return invalidFormat error when applying layout with invalid positions', () => {
            const doc = GraphDocument.create({ title: 'Test' }).getValue();
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();

            doc.addNode(node);

            const res = doc.applyLayout([
                { nodeId: 'n1', x: NaN, y: 100 }
            ]);
            expect(res.isFailure()).toBe(true);
            const error = res.getError();
            expect(error.type).toBe('validation/invalid-format');
            if (error.type === 'validation/invalid-format') {
                expect(error.field).toBe('coordinates');
            }
        });
    });
});
