import { Node } from '../Node';
import { Position } from '../Position';
import { NodeData } from '../NodeData';

describe('Node Entity', () => {
    it('should create a valid node', () => {
        const pos = Position.create(0, 0).getValue();
        const result = Node.create({
            type: 'service',
            label: 'My Service',
            position: pos
        });

        expect(result.isSuccess()).toBe(true);
        const node = result.getValue();
        expect(node.label).toBe('My Service');
        expect(node.position.equals(pos)).toBe(true);
    });

    it('should fail with empty label', () => {
        const pos = Position.create(0, 0).getValue();
        const result = Node.create({
            type: 'service',
            label: '',
            position: pos
        });
        expect(result.isFailure()).toBe(true);
    });

    it('should move and emit events (future)', () => {
        const pos = Position.create(0, 0).getValue();
        const node = Node.create({ type: 't', label: 'l', position: pos }).getValue();

        const newPos = Position.create(10, 10).getValue();
        node.moveTo(newPos);

        expect(node.position.equals(newPos)).toBe(true);
        // Phase 2: verify event emission
    });

    it('should update label', () => {
        const pos = Position.create(0, 0).getValue();
        const node = Node.create({ type: 't', label: 'original', position: pos }).getValue();

        node.updateLabel('new');
        expect(node.label).toBe('new');
    });
});
