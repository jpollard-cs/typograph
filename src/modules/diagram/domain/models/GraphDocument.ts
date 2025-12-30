import { Result } from '../shared/Result';
import { GraphId, NodeId, UserId } from '../shared/EntityId';
import { GraphEvent } from './GraphEvent';
import { Node } from './Node';
import { Edge } from './Edge';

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
    private constructor(
        public readonly id: GraphId,
        public title: string,
        private _nodes: Map<string, Node>, // Map key is string representation of NodeId
        private _edges: Map<string, Edge>,
        private _events: GraphEvent[],
        private _cursor: number,
        public readonly userId?: UserId,
        public theme: string = 'light',
        public configuration?: GraphConfiguration
    ) { }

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
            [] as GraphEvent[],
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
        events: GraphEvent[];
        cursor: number;
        userId?: string;
        theme?: string;
        configuration?: GraphConfiguration;
    }): GraphDocument {
        const nodeMap = new Map<string, Node>();
        props.nodes.forEach(n => nodeMap.set(n.id.toString(), n));

        const edgeMap = new Map<string, Edge>();
        props.edges.forEach(e => edgeMap.set(e.id, e));

        const graphId = GraphId.fromString(props.id).getValue();
        const userId = props.userId ? UserId.fromString(props.userId).getValue() : undefined;

        return new GraphDocument(
            graphId,
            props.title,
            nodeMap,
            edgeMap,
            props.events,
            props.cursor,
            userId,
            props.theme,
            props.configuration
        );
    }

    // --- Actions ---

    addNode(node: Node): Result<void> {
        if (this._nodes.has(node.id.toString())) {
            return Result.fail('Node already exists');
        }
        this._nodes.set(node.id.toString(), node);
        // Serialize NodeId to string/object for event? 
        // GraphEvent payload is `any`. Ideally we pass strict DTOs.
        // For now we pass the domain object (which has VO).
        this.recordEvent(GraphEvent.create('add_node', { node }));
        return Result.ok();
    }

    removeNode(id: NodeId): Result<void> {
        const idStr = id.toString();
        if (!this._nodes.has(idStr)) {
            return Result.fail('Node not found');
        }
        this._nodes.delete(idStr);

        const edgesToRemove: string[] = [];
        this._edges.forEach(e => {
            if (e.source === idStr || e.target === idStr) edgesToRemove.push(e.id);
        });
        edgesToRemove.forEach(eid => this._edges.delete(eid));

        this.recordEvent(GraphEvent.create('remove_node', { id: idStr }));
        edgesToRemove.forEach(eid => this.recordEvent(GraphEvent.create('remove_edge', { id: eid })));

        return Result.ok();
    }

    // Overload for string convenience? Maybe not strict DDD but helpful.
    // Let's enforce NodeId.

    moveNode(id: NodeId, position: { x: number, y: number }): Result<void> {
        const node = this._nodes.get(id.toString());
        if (!node) return Result.fail('Node not found');

        node.position = position;
        this.recordEvent(GraphEvent.create('move_node', { id: id.toString(), position }));
        return Result.ok();
    }

    addEdge(edge: Edge): Result<void> {
        if (this._edges.has(edge.id)) return Result.fail('Edge already exists');

        // Validate existence
        if (!this._nodes.has(edge.source)) return Result.fail('Source node not found');
        if (!this._nodes.has(edge.target)) return Result.fail('Target node not found');

        this._edges.set(edge.id, edge);
        this.recordEvent(GraphEvent.create('add_edge', { edge }));
        return Result.ok();
    }

    // ... other methods kept similar

    get nodes(): Node[] {
        return Array.from(this._nodes.values());
    }

    // ... getters

    get events(): GraphEvent[] {
        return this._events;
    }

    private recordEvent(event: GraphEvent): void {
        if (this._cursor < this._events.length) {
            this._events = this._events.slice(0, this._cursor);
        }
        this._events.push(event);
        this._cursor++;
    }
}
