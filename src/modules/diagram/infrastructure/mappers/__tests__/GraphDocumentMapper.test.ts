import { describe, it, expect } from 'vitest'

import { GraphDoc } from '../../../../../core/graphSchema'
import { EventFactory } from '../../../domain/events/EventFactory'
import { GraphDocument } from '../../../domain/models/GraphDocument'
import { Node } from '../../../domain/models/Node'
import { Position } from '../../../domain/models/Position'
import { GraphDocumentMapper } from '../GraphDocumentMapper'

import type { NodeDataUpdatedEvent } from '../../../domain/events/GraphDomainEvent'

describe('GraphDocumentMapper', () => {
  it('preserves edge handles across full document round trips', () => {
    const dto = GraphDoc.parse({
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'Edge handles',
      theme: 'neutral',
      snapshot: {
        nodes: [],
        edges: [
          {
            id: 'edge-1',
            source: 'node-1',
            target: 'node-2',
            sourceHandle: 'right-source',
            targetHandle: 'left-target',
          },
        ],
      },
      events: [],
    })

    const restored = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(dto))

    expect(restored.snapshot.edges[0]).toMatchObject({
      sourceHandle: 'right-source',
      targetHandle: 'left-target',
    })
  })

  it('preserves exact type-pack dependencies across domain round trips', () => {
    const dependencies = [
      {
        id: '@acme/platform',
        version: '1.0.0',
        integrity: `sha256-${'A'.repeat(43)}=`,
      },
    ]
    const dto = GraphDoc.parse({
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'External Types',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      typeDependencies: dependencies,
    })

    const restored = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(dto))
    expect(restored.typeDependencies).toEqual(dependencies)
  })

  it('preserves extensions across domain round trips', () => {
    const extensions = {
      '@typograph/type-system': {
        schemaVersion: '1.1.0',
        packs: [],
        overlay: { disabledTypeIds: ['@acme/platform/service'], typeOverrides: {} },
      },
    }
    const dto = GraphDoc.parse({
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'Extensions',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      extensions,
    })

    const restored = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(dto))
    expect(restored.extensions).toEqual(extensions)
  })

  it('omits undefined metadata.userId so JsonObject export schemas accept the DTO', () => {
    const dto = GraphDoc.parse({
      kind: 'orchestrator.graph',
      version: '1.1.0',
      title: 'No user',
      theme: 'neutral',
      snapshot: { nodes: [], edges: [] },
      events: [],
      metadata: { id: 'current' },
    })

    const restored = GraphDocumentMapper.toDTO(GraphDocumentMapper.toDomain(dto))
    expect(restored.metadata).toEqual({ id: 'current' })
    expect(restored.metadata).not.toHaveProperty('userId')
  })

  describe('Event ID Stability', () => {
    it('should preserve event IDs when converting to DTO and back to domain', () => {
      // Create a document and add a node to generate an event
      const doc = GraphDocument.create({ title: 'Test Document' }).getValue()
      const node = Node.create({
        id: 'n1',
        type: 'default',
        label: 'Node 1',
        position: Position.create(100, 100).getValue(),
      }).getValue()

      doc.addNode(node)

      // Convert to DTO (this will generate event IDs for new events)
      const dto1 = GraphDocumentMapper.toDTO(doc)

      // Verify the DTO has event IDs
      expect(dto1.events).toBeDefined()
      expect(dto1.events.length).toBeGreaterThan(0)
      expect(dto1.events[0].id).toBeDefined()

      const originalEventId = dto1.events[0].id

      // Convert back to domain
      const restoredDoc = GraphDocumentMapper.toDomain(dto1)

      // Convert to DTO again
      const dto2 = GraphDocumentMapper.toDTO(restoredDoc)

      // Verify that the event ID is preserved
      expect(dto2.events[0].id).toBe(originalEventId)
    })

    it('should preserve event IDs for multiple events', () => {
      const doc = GraphDocument.create({ title: 'Multi Event Test' }).getValue()

      // Add multiple nodes to create multiple events
      const node1 = Node.create({
        id: 'n1',
        type: 'default',
        label: 'Node 1',
        position: Position.create(0, 0).getValue(),
      }).getValue()

      const node2 = Node.create({
        id: 'n2',
        type: 'default',
        label: 'Node 2',
        position: Position.create(100, 100).getValue(),
      }).getValue()

      doc.addNode(node1)
      doc.addNode(node2)

      // First conversion
      const dto1 = GraphDocumentMapper.toDTO(doc)
      const originalEventIds = dto1.events.map((e) => e.id)

      // Round trip
      const restoredDoc = GraphDocumentMapper.toDomain(dto1)
      const dto2 = GraphDocumentMapper.toDTO(restoredDoc)

      // Verify all event IDs are preserved
      const restoredEventIds = dto2.events.map((e) => e.id)
      expect(restoredEventIds).toEqual(originalEventIds)
    })

    it('should preserve event IDs within transaction events', () => {
      const doc = GraphDocument.create({ title: 'Transaction Test' }).getValue()

      const node = Node.create({
        id: 'n1',
        type: 'default',
        label: 'Node 1',
        position: Position.create(0, 0).getValue(),
      }).getValue()

      doc.addNode(node)

      // Remove the node (this creates a transaction with multiple events)
      doc.removeNode(node.id)

      // First conversion
      const dto1 = GraphDocumentMapper.toDTO(doc)

      // Find transaction event
      const transactionEvent = dto1.events.find((e) => e.op === 'transaction')
      const payloadWithEvents = transactionEvent?.payload as
        { events?: Array<{ id: string }> } | undefined
      if (transactionEvent && payloadWithEvents?.events) {
        const nestedEventIds = payloadWithEvents.events.map((e) => e.id)

        // Round trip
        const restoredDoc = GraphDocumentMapper.toDomain(dto1)
        const dto2 = GraphDocumentMapper.toDTO(restoredDoc)

        const restoredTransactionEvent = dto2.events.find((e) => e.op === 'transaction')
        expect(restoredTransactionEvent).toBeDefined()

        const restoredPayloadWithEvents = restoredTransactionEvent?.payload as
          { events?: Array<{ id: string }> } | undefined
        if (restoredTransactionEvent && restoredPayloadWithEvents?.events) {
          const restoredNestedEventIds = restoredPayloadWithEvents.events.map((e) => e.id)
          expect(restoredNestedEventIds).toEqual(nestedEventIds)
        }
      }
    })

    it('should generate new IDs for events created in domain that do not have IDs yet', () => {
      const doc = GraphDocument.create({ title: 'New Event Test' }).getValue()
      const node = Node.create({
        id: 'n1',
        type: 'default',
        label: 'Node 1',
        position: Position.create(0, 0).getValue(),
      }).getValue()

      doc.addNode(node)

      // Convert to DTO - should generate IDs for new events
      const dto = GraphDocumentMapper.toDTO(doc)

      expect(dto.events.length).toBeGreaterThan(0)
      expect(dto.events[0].id).toBeDefined()
      expect(typeof dto.events[0].id).toBe('string')
      expect(dto.events[0].id.length).toBeGreaterThan(0)
    })
  })

  describe('NodeDataUpdated event handling', () => {
    it('should map NodeDataUpdated domain event to DTO format', () => {
      const domainEvent = EventFactory.nodeDataUpdated('node-1', {
        description: 'Updated description',
        bgColor: '#ff0000',
        expanded: true,
      })

      const dtoEvent = GraphDocumentMapper['mapEventToDTO'](domainEvent)

      expect(dtoEvent.op).toBe('update_node')
      expect((dtoEvent.payload as any).id).toBe('node-1')
      expect((dtoEvent.payload as any).patch.data).toEqual({
        description: 'Updated description',
        bgColor: '#ff0000',
        expanded: true,
      })
    })

    it('should handle NodeDataUpdated in full document export', () => {
      const mockDoc = {
        kind: 'orchestrator.graph',
        version: '1.0.0',
        title: 'Test Diagram',
        theme: 'neutral',
        snapshot: {
          nodes: [
            {
              id: 'node-1',
              type: 'service',
              label: 'Service',
              position: { x: 0, y: 0 },
              data: { description: 'Test', expanded: true },
            },
          ],
          edges: [],
        },
        events: [
          {
            id: 'evt_1',
            op: 'add_node',
            ts: Date.now(),
            actor: 'user',
            payload: {
              node: {
                id: 'node-1',
                type: 'service',
                label: 'Service',
                position: { x: 0, y: 0 },
                data: {},
              },
            },
          },
          {
            id: 'evt_2',
            op: 'update_node',
            ts: Date.now(),
            actor: 'user',
            payload: {
              id: 'node-1',
              patch: { data: { expanded: true } },
            },
          },
        ],
      }

      const validated = GraphDoc.parse(mockDoc)
      const domainDoc = GraphDocumentMapper.toDomain(validated)

      // Should not throw when exporting
      expect(() => {
        const exported = GraphDocumentMapper.toDTO(domainDoc)
        expect(exported.events).toHaveLength(2)
        expect(exported.events[1].op).toBe('update_node')
      }).not.toThrow()
    })

    it('should handle complex NodeDataUpdated scenarios', () => {
      const testCases = [
        { bgColor: '#00ff00' },
        { textColor: '#ffffff' },
        { expanded: true },
        { description: 'New text' },
        {
          bgColor: '#ff0000',
          textColor: '#000000',
          description: 'Complex update',
          expanded: false,
        },
      ]

      testCases.forEach((data) => {
        const event = EventFactory.nodeDataUpdated('test-node', data)
        const dto = GraphDocumentMapper['mapEventToDTO'](event)

        expect(dto.op).toBe('update_node')
        expect((dto.payload as any).patch.data).toEqual(data)
      })
    })

    it('should preserve event IDs during round-trip conversion', () => {
      const originalEvent = EventFactory.nodeDataUpdated('node-1', { expanded: true })
      const dto = GraphDocumentMapper['mapEventToDTO'](originalEvent)
      const restored = GraphDocumentMapper['mapEventToDomain'](dto)

      expect(restored?.id).toBe(originalEvent.id)
      expect(restored?.type).toBe('NodeDataUpdated')
      const nodeDataEvent = restored as NodeDataUpdatedEvent
      expect(nodeDataEvent?.nodeId).toBe('node-1')
    })

    it('should map DTO update_node with patch.data to NodeDataUpdated domain event', () => {
      const dtoEvent = {
        id: 'evt_test',
        op: 'update_node' as const,
        ts: Date.now(),
        actor: 'user',
        payload: {
          id: 'node-1',
          patch: {
            data: {
              bgColor: '#ff0000',
              expanded: true,
            },
          },
        },
      }

      const domainEvent = GraphDocumentMapper['mapEventToDomain'](dtoEvent)

      expect(domainEvent).not.toBeNull()
      expect(domainEvent?.type).toBe('NodeDataUpdated')
      const nodeDataEvent = domainEvent as NodeDataUpdatedEvent
      expect(nodeDataEvent?.nodeId).toBe('node-1')
      expect(nodeDataEvent?.data).toEqual({
        bgColor: '#ff0000',
        expanded: true,
      })
    })
  })
})
