import { Result } from '../shared/Result';
import { GraphDocument } from '../models/GraphDocument';
import { GraphDomainEvent } from './GraphDomainEvent';
import { Node } from '../models/Node';
import { Edge } from '../models/Edge';
import { NodeId, EdgeId } from '../shared/EntityId';
import { Position } from '../models/Position';
import { NodeData } from '../models/NodeData';

export type ReducerFunction = (doc: GraphDocument, event: GraphDomainEvent) => Result<void>;

export class EventHandlerRegistry {
    private reducers: Map<string, ReducerFunction> = new Map();

    constructor() {
        this.registerDefaults();
    }

    public register(eventType: string, reducer: ReducerFunction) {
        this.reducers.set(eventType, reducer);
    }

    public apply(doc: GraphDocument, event: GraphDomainEvent): Result<void> {
        const reducer = this.reducers.get(event.type);
        if (!reducer) {
            // Ignore unknown events or fail? 
            // For robustness, ignoring might be safer for forward compat, 
            // but for strictness failure is better. Let's start strict.
            return Result.fail(`No reducer registered for event type: ${event.type}`);
        }
        return reducer(doc, event);
    }

    private registerDefaults() {
        this.register('NodeCreated', (doc, e) => this.handleNodeCreated(doc, e as any));
        this.register('NodeMoved', (doc, e) => this.handleNodeMoved(doc, e as any));
        this.register('NodeLabelUpdated', (doc, e) => this.handleNodeLabelUpdated(doc, e as any));
        this.register('NodeDataUpdated', (doc, e) => this.handleNodeDataUpdated(doc, e as any));
        this.register('NodeRemoved', (doc, e) => this.handleNodeRemoved(doc, e as any));
        this.register('EdgeCreated', (doc, e) => this.handleEdgeCreated(doc, e as any));
        this.register('EdgeRemoved', (doc, e) => this.handleEdgeRemoved(doc, e as any));
        this.register('TransactionCommitted', (doc, e) => this.handleTransaction(doc, e as any));
    }

    // --- Reducers ---

    private handleNodeCreated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeCreatedEvent): Result<void> {
        const result = Node.restore({
            id: event.nodeId,
            type: event.nodeType,
            label: event.label,
            position: event.position,
            data: event.data
        });

        if (result.isFailure()) return Result.fail(result.getError());

        // Direct state mutation on doc (accessed via internal/friend-like manner or public API?)
        // Since Reducer is separate, it needs access.
        // Option 1: GraphDocument generic "addNode" method (we have this).
        // Option 2: GraphDocument exposes internal maps (it processes events).
        // Let's use the public API `addNode` but we need to bypass "recording" the event again?
        // Ah, `apply` is for *rehydrating* or *applying* an event that ALREADY happened.
        // Calling `addNode` would create a NEW event.
        // We need a way to mutate state WITHOUT side effects (recording).
        // 'Internal' mutation methods on GraphDocument?

        // For now, I will use "Actions" on Doc that MIGHT record events, which is wrong for Rehydration.
        // I need to separate "Command" (creates event) vs "Apply" (updates state).
        // This suggests I need to refactor GraphDocument to expose "applyNodeCreated" etc, 
        // OR expose state modifiers to this Registry.

        // Let's assume for this step, I will add `internalAddNode` etc to GraphDocument PUBLICLY but internal use.
        // OR better: GraphDocument passes ITSELF to registry, and registry calls `doc.state.nodes.set(...)`.
        // But `_nodes` is private.

        // Let's add `internal*` methods to GraphDocument in the next step.
        // For now, I'll write the logic assuming they exist or using `any` cast to access privates (pragmatic for now).

        const node = result.getValue();
        (doc as any)._nodes.set(node.id.toString(), node);
        return Result.ok();
    }

    private handleNodeMoved(doc: GraphDocument, event: import('./GraphDomainEvent').NodeMovedEvent): Result<void> {
        const node = (doc as any)._nodes.get(event.nodeId);
        if (!node) return Result.fail(`Node not found: ${event.nodeId}`);

        const posResult = Position.create(event.position.x, event.position.y);
        if (posResult.isFailure()) return Result.fail(posResult.getError());

        node.moveTo(posResult.getValue());
        return Result.ok();
    }

    private handleNodeLabelUpdated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeLabelUpdatedEvent): Result<void> {
        const node = (doc as any)._nodes.get(event.nodeId);
        if (!node) return Result.fail(`Node not found: ${event.nodeId}`);
        node.updateLabel(event.label);
        return Result.ok();
    }

    private handleNodeDataUpdated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeDataUpdatedEvent): Result<void> {
        const node = (doc as any)._nodes.get(event.nodeId);
        if (!node) return Result.fail(`Node not found: ${event.nodeId}`);

        const currentDTO = node.data.toDTO();
        const merged = { ...currentDTO, ...event.data };
        const newDataRes = NodeData.create(merged);

        if (newDataRes.isFailure()) return Result.fail(newDataRes.getError());

        node.updateData(newDataRes.getValue());
        return Result.ok();
    }


    private handleNodeRemoved(doc: GraphDocument, event: import('./GraphDomainEvent').NodeRemovedEvent): Result<void> {
        (doc as any)._nodes.delete(event.nodeId);
        // Also clean up edges? 
        // Event sourcing usually records EdgeRemoved events separately if they were removed.
        // But cascaded delete? If the command generated cascaded events, they are in the log.
        // So we strictly only do what the event says: remove the node.
        return Result.ok();
    }

    private handleEdgeCreated(doc: GraphDocument, event: import('./GraphDomainEvent').EdgeCreatedEvent): Result<void> {
        const edgeIdRes = EdgeId.fromString(event.edgeId);
        if (edgeIdRes.isFailure()) return Result.fail(edgeIdRes.getError());

        const edge = new Edge(
            edgeIdRes.getValue(),
            event.sourceIds.source,
            event.sourceIds.target
        );
        (doc as any)._edges.set(edge.id.toString(), edge); // Assuming GraphDocument uses string keys for Map
        return Result.ok();
    }

    private handleEdgeRemoved(doc: GraphDocument, event: import('./GraphDomainEvent').EdgeRemovedEvent): Result<void> {
        (doc as any)._edges.delete(event.edgeId);
        return Result.ok();
    }

    private handleTransaction(doc: GraphDocument, event: import('./GraphDomainEvent').TransactionEvent): Result<void> {
        for (const subEvent of event.events) {
            const res = this.apply(doc, subEvent);
            if (res.isFailure()) return res;
        }
        return Result.ok();
    }
}
