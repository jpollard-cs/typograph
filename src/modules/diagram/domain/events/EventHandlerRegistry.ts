import { Result } from '../shared/Result';
import { DomainError, DomainErrors } from '../shared/DomainError';
import { GraphDocument } from '../models/GraphDocument';
import { GraphDomainEvent } from './GraphDomainEvent';
import { Node } from '../models/Node';
import { Edge } from '../models/Edge';
import { NodeId, EdgeId } from '../shared/EntityId';
import { Position } from '../models/Position';
import { NodeData } from '../models/NodeData';

export type ReducerFunction = (doc: GraphDocument, event: GraphDomainEvent) => Result<void, DomainError>;

export class EventHandlerRegistry {
    private reducers: Map<string, ReducerFunction> = new Map();

    constructor() {
        this.registerDefaults();
    }

    public register(eventType: string, reducer: ReducerFunction) {
        this.reducers.set(eventType, reducer);
    }

    public apply(doc: GraphDocument, event: GraphDomainEvent): Result<void, DomainError> {
        const reducer = this.reducers.get(event.type);
        if (!reducer) {
            // Ignore unknown events or fail? 
            // For robustness, ignoring might be safer for forward compat, 
            // but for strictness failure is better. Let's start strict.
            return Result.fail(DomainErrors.internalError(`No reducer registered for event type: ${event.type}`));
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

    private handleNodeCreated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeCreatedEvent): Result<void, DomainError> {
        const result = Node.restore({
            id: event.nodeId,
            type: event.nodeType,
            label: event.label,
            position: event.position,
            data: event.data
        });

        if (result.isFailure()) {
            const error = result.getError();
            if (typeof error === 'string') {
                return Result.fail(DomainErrors.customValidation(error));
            }
            return Result.fail(error as DomainError);
        }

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
        doc._applyNodeCreated(node);
        return Result.ok();
    }

    private handleNodeMoved(doc: GraphDocument, event: import('./GraphDomainEvent').NodeMovedEvent): Result<void, DomainError> {
        const posResult = Position.create(event.position.x, event.position.y);

        if (posResult.isFailure()) {
            const error = posResult.getError();
            if (typeof error === 'string') return Result.fail(DomainErrors.customValidation(error));
            return Result.fail(error as DomainError);
        }

        doc._applyNodeMoved(event.nodeId, posResult.getValue());
        return Result.ok();
    }

    private handleNodeLabelUpdated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeLabelUpdatedEvent): Result<void, DomainError> {
        doc._applyNodeLabelUpdated(event.nodeId, event.label);
        return Result.ok();
    }

    private handleNodeDataUpdated(doc: GraphDocument, event: import('./GraphDomainEvent').NodeDataUpdatedEvent): Result<void, DomainError> {
        const newDataRes = NodeData.create(event.data);

        if (newDataRes.isFailure()) {
            const error = newDataRes.getError();
            if (typeof error === 'string') return Result.fail(DomainErrors.customValidation(error));
            return Result.fail(error as DomainError);
        }

        doc._applyNodeDataUpdated(event.nodeId, newDataRes.getValue());
        return Result.ok();
    }


    private handleNodeRemoved(doc: GraphDocument, event: import('./GraphDomainEvent').NodeRemovedEvent): Result<void, DomainError> {
        doc._applyNodeRemoved(event.nodeId);
        // Also clean up edges? 
        // Event sourcing usually records EdgeRemoved events separately if they were removed.
        // But cascaded delete? If the command generated cascaded events, they are in the log.
        // So we strictly only do what the event says: remove the node.
        return Result.ok();
    }

    private handleEdgeCreated(doc: GraphDocument, event: import('./GraphDomainEvent').EdgeCreatedEvent): Result<void, DomainError> {
        const edgeIdRes = EdgeId.fromString(event.edgeId);
        if (edgeIdRes.isFailure()) return Result.fail(DomainErrors.customValidation(edgeIdRes.getError())); // EdgeId returns string error

        const edge = new Edge(
            edgeIdRes.getValue(),
            event.sourceIds.source,
            event.sourceIds.target
        );
        doc._applyEdgeCreated(edge);
        return Result.ok();
    }

    private handleEdgeRemoved(doc: GraphDocument, event: import('./GraphDomainEvent').EdgeRemovedEvent): Result<void, DomainError> {
        doc._applyEdgeRemoved(event.edgeId);
        return Result.ok();
    }

    private handleTransaction(doc: GraphDocument, event: import('./GraphDomainEvent').TransactionEvent): Result<void, DomainError> {
        for (const subEvent of event.events) {
            const res = this.apply(doc, subEvent);
            if (res.isFailure()) return res;
        }
        return Result.ok();
    }
}
