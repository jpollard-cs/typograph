import { describe, it, expect } from 'vitest';
import { Container } from '../../modules/diagram/infrastructure/container';
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument';
import { Node } from '../../modules/diagram/domain/models/Node';
import { Position } from '../../modules/diagram/domain/models/Position';
import { NodeId } from '../../modules/diagram/domain/shared/EntityId';

// Mock localStorage if missing
if (typeof localStorage === 'undefined') {
    const store: Record<string, string> = {};
    (global as any).localStorage = {
        getItem: (key: string) => store[key] || null,
        setItem: (key: string, value: string) => { store[key] = value; },
        removeItem: (key: string) => { delete store[key]; }
    };
}

describe('Architecture Flow - EntityId & DDD', () => {
    it('should create, save, and load a graph document with VOs', async () => {
        // 1. Create Domain Entity
        const docResult = GraphDocument.create({ title: 'Test DDD Graph', id: 'test-doc-1' });
        expect(docResult.isSuccess()).toBe(true);
        const doc = docResult.getValue();

        expect(doc.id.toString()).toBe('test-doc-1');

        // 2. Add Node
        const nodeId = NodeId.create();
        doc.addNode(Node.create({
            id: nodeId.toString(),
            type: 'box',
            label: 'Test Node',
            position: Position.create(100, 100).getValue()
        }).getValue());
        expect(doc.nodes.length).toBe(1);
        expect(doc.nodes[0].id.equals(nodeId)).toBe(true);

        // 3. Save using Repo directly
        const container = Container.getInstance();
        const repo = container.getGraphRepository();

        const saveRes = await repo.save(doc);
        expect(saveRes.isSuccess()).toBe(true);

        // 4. Load
        const loadRes = await repo.findById(doc.id);
        expect(loadRes.isSuccess()).toBe(true);

        const loaded = loadRes.getValue();
        expect(loaded).toBeDefined();
        expect(loaded?.nodes.length).toBe(1);
        expect(loaded?.nodes[0].id.toString()).toBe(nodeId.toString());
    });
});
