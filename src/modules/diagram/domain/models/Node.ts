import { NodeId } from '../shared/EntityId';

export interface NodePosition {
    x: number;
    y: number;
}

export interface NodeData {
    description?: string;
    [key: string]: any;
}

export class Node {
    constructor(
        public readonly id: NodeId,
        public type: string,
        public label: string,
        public position: NodePosition,
        public data: NodeData = {}
    ) { }

    static create(props: {
        id?: string; // Optional, can be provided as string or generates new
        type: string;
        label: string;
        position: NodePosition;
        data?: NodeData;
    }): Node {
        const nodeId = props.id
            ? NodeId.fromString(props.id).getValue()
            : NodeId.create();

        return new Node(
            nodeId,
            props.type,
            props.label,
            props.position,
            props.data || {}
        );
    }
}
