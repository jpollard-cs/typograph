import { describe, it, expect } from 'vitest';
import { GraphDocumentMapper } from '../GraphDocumentMapper';
import { GraphDocument } from '../../../domain/models/GraphDocument';
import { Node } from '../../../domain/models/Node';
import { Position } from '../../../domain/models/Position';

describe('GraphDocumentMapper', () => {
    describe('Event ID Stability', () => {
        it('should preserve event IDs when converting to DTO and back to domain', () => {
            // Create a document and add a node to generate an event
            const doc = GraphDocument.create({ title: 'Test Document' }).getValue();
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(100, 100).getValue()
            }).getValue();
            
            doc.addNode(node);
            
            // Convert to DTO (this will generate event IDs for new events)
            const dto1 = GraphDocumentMapper.toDTO(doc);
            
            // Verify the DTO has event IDs
            expect(dto1.events).toBeDefined();
            expect(dto1.events.length).toBeGreaterThan(0);
            expect(dto1.events[0].id).toBeDefined();
            
            const originalEventId = dto1.events[0].id;
            
            // Convert back to domain
            const restoredDoc = GraphDocumentMapper.toDomain(dto1);
            
            // Convert to DTO again
            const dto2 = GraphDocumentMapper.toDTO(restoredDoc);
            
            // Verify that the event ID is preserved
            expect(dto2.events[0].id).toBe(originalEventId);
        });

        it('should preserve event IDs for multiple events', () => {
            const doc = GraphDocument.create({ title: 'Multi Event Test' }).getValue();
            
            // Add multiple nodes to create multiple events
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
            
            // First conversion
            const dto1 = GraphDocumentMapper.toDTO(doc);
            const originalEventIds = dto1.events.map(e => e.id);
            
            // Round trip
            const restoredDoc = GraphDocumentMapper.toDomain(dto1);
            const dto2 = GraphDocumentMapper.toDTO(restoredDoc);
            
            // Verify all event IDs are preserved
            const restoredEventIds = dto2.events.map(e => e.id);
            expect(restoredEventIds).toEqual(originalEventIds);
        });

        it('should preserve event IDs within transaction events', () => {
            const doc = GraphDocument.create({ title: 'Transaction Test' }).getValue();
            
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();
            
            doc.addNode(node);
            
            // Remove the node (this creates a transaction with multiple events)
            doc.removeNode(node.id);
            
            // First conversion
            const dto1 = GraphDocumentMapper.toDTO(doc);
            
            // Find transaction event
            const transactionEvent = dto1.events.find(e => e.op === 'transaction');
            if (transactionEvent && transactionEvent.payload.events) {
                const nestedEventIds = transactionEvent.payload.events.map((e: any) => e.id);
                
                // Round trip
                const restoredDoc = GraphDocumentMapper.toDomain(dto1);
                const dto2 = GraphDocumentMapper.toDTO(restoredDoc);
                
                const restoredTransactionEvent = dto2.events.find(e => e.op === 'transaction');
                expect(restoredTransactionEvent).toBeDefined();
                
                if (restoredTransactionEvent && restoredTransactionEvent.payload.events) {
                    const restoredNestedEventIds = restoredTransactionEvent.payload.events.map((e: any) => e.id);
                    expect(restoredNestedEventIds).toEqual(nestedEventIds);
                }
            }
        });

        it('should generate new IDs for events created in domain that do not have IDs yet', () => {
            const doc = GraphDocument.create({ title: 'New Event Test' }).getValue();
            const node = Node.create({
                id: 'n1',
                type: 'default',
                label: 'Node 1',
                position: Position.create(0, 0).getValue()
            }).getValue();
            
            doc.addNode(node);
            
            // Convert to DTO - should generate IDs for new events
            const dto = GraphDocumentMapper.toDTO(doc);
            
            expect(dto.events.length).toBeGreaterThan(0);
            expect(dto.events[0].id).toBeDefined();
            expect(typeof dto.events[0].id).toBe('string');
            expect(dto.events[0].id.length).toBeGreaterThan(0);
        });
    });
});
