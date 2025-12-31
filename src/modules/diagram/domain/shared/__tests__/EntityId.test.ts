import { describe, it, expect } from 'vitest';
import { GraphId, NodeId, UserId } from '../EntityId';

describe('EntityId', () => {
    it('should create unique graph ids', () => {
        const id1 = GraphId.create();
        const id2 = GraphId.create();
        expect(id1.toString()).toMatch(/^graph_/);
        expect(id1.equals(id2)).toBe(false);
    });

    it('should create ids from string', () => {
        const raw = 'graph_123';
        const idResult = GraphId.fromString(raw);
        expect(idResult.isSuccess()).toBe(true);
        expect(idResult.getValue().toString()).toBe(raw);
    });

    it('should fail on empty string', () => {
        const idResult = GraphId.fromString('');
        expect(idResult.isFailure()).toBe(true);
    });

    it('should check equality', () => {
        const id1 = GraphId.fromString('abc').getValue();
        const id2 = GraphId.fromString('abc').getValue();
        const id3 = NodeId.fromString('abc').getValue(); // Different class (if structural typing doesn't prevent it, logic should)

        expect(id1.equals(id2)).toBe(true);
        // Note: Abstract EntityId check equality by value, but TypeScript prevents passing different types if typed strictly.
        // Runtime check:
        expect(id1.equals(id3 as any)).toBe(false); // Should return false due to instanceof check
    });
});
