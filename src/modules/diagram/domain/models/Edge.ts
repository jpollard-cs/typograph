export interface EdgeStyle {
    animated?: boolean;
    dashed?: boolean;
    color?: string;
    width?: number;
}

export class Edge {
    constructor(
        public readonly id: string, // Edges might be simpler or we can introduce EdgeId. Let's stick to string for Edge ID for now to avoid over-engineering unless requested explicitly for ALL? 
        // Plan said "Subclasses/Types: GraphId, NodeId, UserId". EdgeId wasn't explicitly listed but implied? 
        // Let's stick to string for Edge ID for now to reduce friction, or just generic EntityId?
        // User asked "Ids as primitives or DDD value objects e.g. EntityId?". 
        // Ideally EdgeId too.
        public readonly source: string, // NodeIds as strings or VOs? Ideally VOs.
        public readonly target: string,
        public label?: string,
        public style: EdgeStyle = { animated: true },
        public data: Record<string, any> = {}
    ) { }

    // Actually, if Node uses NodeId, Edge should reference them by NodeId or string value?
    // Ideally Reference by ID Value Object if we go full DDD. 
    // But for Edge -> Node references, usually the ID string is sufficient unless we pass NodeId objects around.
    // Let's refactor Edge to keep source/target as strings for serialization simplicity OR use NodeId.
    // Sticking to Primitive for references (foreign keys) is often pragmatic, but VOs are safer.
    // Let's use string for `source` and `target` to minimize mapper complexity for now, 
    // but `id` could be `EdgeId` if we want. 
    // Given I didn't create `EdgeId`, I'll keep `id` as string.

    static create(props: {
        id: string;
        source: string;
        target: string;
        label?: string;
        style?: EdgeStyle;
        data?: Record<string, any>;
    }): Edge {
        return new Edge(
            props.id,
            props.source,
            props.target,
            props.label,
            props.style,
            props.data
        );
    }
}
