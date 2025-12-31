import { describe, it, expect } from 'vitest';
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument';
import { Node } from '../../modules/diagram/domain/models/Node';
import { Position } from '../../modules/diagram/domain/models/Position';
import { EventFactory } from '../../modules/diagram/domain/events/EventFactory';
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper';

describe('GraphDocument Transactions', () => {
    it('should commit a transaction with multiple events', () => {
        const doc = GraphDocument.create({ title: 'Transaction Test' }).getValue();

        // 1. Create updates manually or via a future 'Service' that bundles them?
        // For now, we manually construct events to pass to commitTransaction, strict mode.

        const node1 = Node.create({
            id: 'n1', type: 'box', label: 'Batch Node 1',
            position: Position.create(10, 10).getValue()
        }).getValue();

        const node2 = Node.create({
            id: 'n2', type: 'box', label: 'Batch Node 2',
            position: Position.create(20, 20).getValue()
        }).getValue();

        // 2. Commit Transaction
        const events = [
            EventFactory.nodeCreated(node1),
            EventFactory.nodeCreated(node2)
        ];

        const res = doc.commitTransaction(events);

        expect(res.isSuccess()).toBe(true);
        expect(doc.nodes.length).toBe(2);
        expect(doc.events.length).toBe(1); // 1 Transaction Event
        expect(doc.events[0].type).toBe('TransactionCommitted');

        const txEvent = doc.events[0] as any;
        expect(txEvent.events.length).toBe(2);
    });

    it('should map transactions to DTO and back', () => {
        const doc = GraphDocument.create({ title: 'Mapper Test' }).getValue();
        const node1 = Node.create({
            id: 'n1', type: 'box', label: 'Mapped Node',
            position: Position.create(0, 0).getValue()
        }).getValue();

        doc.commitTransaction([EventFactory.nodeCreated(node1)]);

        // To DTO
        const dto = GraphDocumentMapper.toDTO(doc);
        expect(dto.events.length).toBe(1);
        expect(dto.events[0].op).toBe('transaction');
        expect(dto.events[0].payload.events).toHaveLength(1);

        // From DTO
        const restored = GraphDocumentMapper.toDomain(dto);
        expect(restored.nodes.length).toBe(1);
        expect(restored.nodes[0].id.toString()).toBe('n1');
        expect(restored.events.length).toBe(1);
        expect(restored.events[0].type).toBe('TransactionCommitted');
    });
});
