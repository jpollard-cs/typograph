import { describe, it, expect } from 'vitest';
import { GraphDocument } from '../GraphDocument';
import { Node } from '../Node';
import { NodeId } from '../../shared/EntityId';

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
            position: { x: 0, y: 0 }
        });

        const res = doc.addNode(node);
        expect(res.isSuccess()).toBe(true);
        expect(doc.nodes.length).toBe(1);
        expect(doc.events.length).toBeGreaterThan(0);
        expect(doc.events[0].op).toBe('add_node');
    });

    it('should not add duplicate node', () => {
        const doc = GraphDocument.create({ title: 'Test' }).getValue();
        const node = Node.create({
            id: 'n1',
            type: 'default',
            label: 'Node 1',
            position: { x: 0, y: 0 }
        });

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
            position: { x: 0, y: 0 }
        });
        doc.addNode(node);

        const res = doc.removeNode(node.id);
        expect(res.isSuccess()).toBe(true);
        expect(doc.nodes.length).toBe(0);
        // events: add_node, remove_node
        expect(doc.events.length).toBe(2);
        expect(doc.events[1].op).toBe('remove_node');
    });
});
