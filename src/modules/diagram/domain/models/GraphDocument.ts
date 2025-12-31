import { Result } from '../shared/Result';
import { GraphId, NodeId, UserId } from '../shared/EntityId';
import { GraphDomainEvent, TransactionEvent } from '../events/GraphDomainEvent';
import { EventHandlerRegistry } from '../events/EventHandlerRegistry';
import { EventFactory } from '../events/EventFactory';
import { Node } from './Node';
import { Edge } from './Edge';
import { Position } from './Position';
import type { TTheme } from '../../../../core/graphSchema';

export interface GraphConfiguration {
    nodeTypes?: {
        type: string;
        label: string;
        style?: {
            bgColor?: string;
            textColor?: string;
            borderColor?: string;
            shape?: string;
        };
        icon?: string;
    }[];
    appearance?: any;
    layout?: any;
}

export class GraphDocument {
    // Internal registry for handling events
    private registry: EventHandlerRegistry;

    // Initial state snapshot for Undo scaling
    private _initialNodes: Map<string, Node>;
    private _initialEdges: Map<string, Edge>;

    private constructor(
        public readonly id: GraphId,
        public title: string,
        // Make these public for Registry access (friend class pattern simulation)
        // In a strict environment, we'd use 'internal' or pass a context object.
        public _nodes: Map<string, Node>,
        public _edges: Map<string, Edge>,
        private _events: GraphDomainEvent[],
        private _cursor: number,
        public readonly userId?: UserId,
        public theme: TTheme = 'light',
        public configuration?: GraphConfiguration
    ) {
        this.registry = new EventHandlerRegistry();

        // Deep clone initial state
        this._initialNodes = new Map();
        _nodes.forEach((n, id) => this._initialNodes.set(id, n.clone()));

        this._initialEdges = new Map();
        _edges.forEach((e, id) => this._initialEdges.set(id, e.clone()));
    }

    static create(props: {
        title: string;
        userId?: string;
        id?: string;
        configuration?: GraphConfiguration;
    }): Result<GraphDocument> {
        if (props.title.trim().length === 0) {
            return Result.fail('Title cannot be empty');
        }

        const graphId = props.id
            ? GraphId.fromString(props.id).getValue()
            : GraphId.create();

        const userId = props.userId
            ? UserId.fromString(props.userId).getValue()
            : undefined;

        return Result.ok(new GraphDocument(
            graphId,
            props.title,
            new Map(),
            new Map(),
            [] as GraphDomainEvent[],
            0,
            userId,
            'light',
            props.configuration
        ));
    }

    static restore(props: {
        id: string;
        title: string;
        nodes: Node[];
        edges: Edge[];
        events: GraphDomainEvent[];
        cursor: number;
        userId?: string;
        theme?: string;
        configuration?: GraphConfiguration;
    }): Result<GraphDocument> { // Return Result to capture restore errors
        const nodeMap = new Map<string, Node>();
        props.nodes.forEach(n => nodeMap.set(n.id.toString(), n));

        const edgeMap = new Map<string, Edge>();
        props.edges.forEach(e => edgeMap.set(e.id.toString(), e));

        const graphIdRes = GraphId.fromString(props.id);
        if (graphIdRes.isFailure()) return Result.fail(graphIdRes.getError());

        const userId = props.userId ? UserId.fromString(props.userId).getValue() : undefined;

        return Result.ok(new GraphDocument(
            graphIdRes.getValue(),
            props.title,
            nodeMap,
            edgeMap,
            props.events,
            props.cursor,
            userId,
            props.theme as TTheme,
            props.configuration
        ));
    }

    // --- Actions ---

    addNode(node: Node): Result<void> {
        if (this._nodes.has(node.id.toString())) {
            return Result.fail('Node already exists');
        }
        const event = EventFactory.nodeCreated(node);
        const result = this.registry.apply(this, event);
        if (result.isFailure()) return result;
        this.recordEvent(event);
        return Result.ok();
    }

    removeNode(id: NodeId): Result<void> {
        return this.removeNodes([id.toString()]);
    }

    updateNode(id: string, patch: { label?: string, data?: any }): Result<void> {
        const node = this._nodes.get(id);
        if (!node) return Result.fail('Node not found');

        const events: GraphDomainEvent[] = [];

        if (patch.label !== undefined && patch.label !== node.label) {
            events.push(EventFactory.nodeLabelUpdated(id, patch.label));
        }

        if (patch.data) {
            events.push(EventFactory.nodeDataUpdated(id, patch.data));
        }

        if (events.length === 0) return Result.ok(); // No changes

        if (events.length === 1) {
            const event = events[0];
            const result = this.registry.apply(this, event);
            if (result.isFailure()) return result;
            this.recordEvent(event);
            return Result.ok();
        }

        return this.commitTransaction(events);
    }


    removeNodes(ids: string[]): Result<void> {
        const events: GraphDomainEvent[] = [];
        const processedNodes = new Set<string>();

        for (const id of ids) {
            if (!this._nodes.has(id)) continue;
            if (processedNodes.has(id)) continue;

            // Edges
            this._edges.forEach(e => {
                if (e.source === id || e.target === id) {
                    // Check if already slated for removal?
                    // Events can overlap if multiple nodes share edges.
                    // We should deduplicate edge removals?
                    // GraphDomainEvent doesn't mind redundant remove if we handle gracefully?
                    // Or we track removedEdgeIds.
                    // For simplicity, let's just generate events. Handler is idempotent?
                    // Actually, if we remove edge E twice in same transaction, it might fail?
                    // Let's filter unique edges.
                }
            });
            processedNodes.add(id);
        }

        // Proper multi-node removal is complex due to shared edges.
        // Let's collect ALL edges to remove first.
        const edgesToRemove = new Set<string>();

        ids.forEach(nodeId => {
            if (!this._nodes.has(nodeId)) return;
            this._edges.forEach(e => {
                if (e.source === nodeId || e.target === nodeId) {
                    edgesToRemove.add(e.id.toString());
                }
            });
        });

        edgesToRemove.forEach(eid => {
            events.push(EventFactory.edgeRemoved(eid));
        });

        ids.forEach(nodeId => {
            if (this._nodes.has(nodeId)) {
                events.push(EventFactory.nodeRemoved(nodeId));
            }
        });

        return this.commitTransaction(events);
    }


    moveNode(id: NodeId, position: { x: number, y: number }): Result<void> {
        const node = this._nodes.get(id.toString());
        if (!node) return Result.fail('Node not found');

        const posResult = Position.create(position.x, position.y);
        if (posResult.isFailure()) return Result.fail(posResult.getError());

        const event = EventFactory.nodeMoved(id.toString(), posResult.getValue());

        const result = this.registry.apply(this, event);
        if (result.isFailure()) return result;

        this.recordEvent(event);
        return Result.ok();
    }

    addEdge(edge: Edge): Result<void> {
        if (this._edges.has(edge.id.toString())) return Result.fail('Edge already exists');
        if (!this._nodes.has(edge.source)) return Result.fail('Source node not found');
        if (!this._nodes.has(edge.target)) return Result.fail('Target node not found');

        const event = EventFactory.edgeCreated(edge);

        const result = this.registry.apply(this, event);
        if (result.isFailure()) return result;

        this.recordEvent(event);
        return Result.ok();
    }

    removeEdge(id: { toString(): string }): Result<void> {
        if (!this._edges.has(id.toString())) return Result.fail('Edge not found');

        const event = EventFactory.edgeRemoved(id.toString());

        const result = this.registry.apply(this, event);
        if (result.isFailure()) return result;

        this.recordEvent(event);
        return Result.ok();
    }

    commitTransaction(events: GraphDomainEvent[]): Result<void> {
        if (events.length === 0) return Result.ok();

        const batchEvent = EventFactory.transaction(events);

        // Apply the batch via registry (which handles recursive apply)
        const result = this.registry.apply(this, batchEvent);
        if (result.isFailure()) return result;

        this.recordEvent(batchEvent);
        return Result.ok();
    }

    // --- Undo/Redo ---

    canUndo(): boolean {
        return this._cursor > 0;
    }

    canRedo(): boolean {
        return this._cursor < this._events.length;
    }

    undo(): Result<void> {
        if (!this.canUndo()) return Result.ok();

        this._cursor--;
        return this.rebuildState();
    }

    redo(): Result<void> {
        if (!this.canRedo()) return Result.ok();

        const event = this._events[this._cursor];
        this._cursor++;

        // Optimization: just apply the event we stepped forward into
        return this.registry.apply(this, event);
    }

    jumpTo(index: number): Result<void> {
        if (index < 0 || index > this._events.length) return Result.fail(`Invalid index: ${index}`);
        this._cursor = index;
        return this.rebuildState();
    }

    private rebuildState(): Result<void> {
        this._nodes.clear();
        this._edges.clear();

        // Restore initial state
        this._initialNodes.forEach((n, id) => this._nodes.set(id, n.clone()));
        this._initialEdges.forEach((e, id) => this._edges.set(id, e.clone()));

        // Replay events up to cursor
        for (let i = 0; i < this._cursor; i++) {
            const event = this._events[i];
            const result = this.registry.apply(this, event);
            if (result.isFailure()) return result;
        }

        return Result.ok();
    }

    // --- Accessors ---

    get cursor(): number {
        return this._cursor;
    }

    get nodes(): Node[] {
        return Array.from(this._nodes.values());
    }

    get edges(): Edge[] {
        return Array.from(this._edges.values());
    }

    get events(): GraphDomainEvent[] {
        return this._events;
    }

    private recordEvent(event: GraphDomainEvent): void {
        if (this._cursor < this._events.length) {
            this._events = this._events.slice(0, this._cursor);
        }
        this._events.push(event);
        this._cursor++;
    }
}
