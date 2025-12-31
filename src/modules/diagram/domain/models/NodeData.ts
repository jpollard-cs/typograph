import { Result } from '../shared/Result';
import { DomainError } from '../shared/DomainError';

/**
 * NodeData Value Object.
 * Encapsulates metadata and styling for a node.
 * Immutable.
 */
export class NodeData {
    private constructor(
        public readonly description?: string,
        public readonly notes?: string,
        public readonly tags: ReadonlyArray<string> = [],
        public readonly bgColor?: string,
        public readonly textColor?: string,
        public readonly expanded?: boolean,
        public readonly customData: Readonly<Record<string, any>> = {}
    ) { }

    public static empty(): NodeData {
        return new NodeData();
    }

    public static create(props: {
        description?: string;
        notes?: string;
        tags?: string[];
        bgColor?: string;
        textColor?: string;
        expanded?: boolean;
        customData?: Record<string, any>;
    }): Result<NodeData, DomainError> {
        return Result.ok(new NodeData(
            props.description,
            props.notes,
            props.tags ? [...props.tags] : [],
            props.bgColor,
            props.textColor,
            props.expanded,
            props.customData ? { ...props.customData } : {}
        ));
    }

    public withDescription(description: string): NodeData {
        return new NodeData(
            description,
            this.notes,
            this.tags,
            this.bgColor,
            this.textColor,
            this.expanded,
            this.customData
        );
    }

    // Adapt from raw object (for mapping from DTO/legacy)
    public static fromRaw(raw: any): NodeData {
        if (!raw) return NodeData.empty();
        return new NodeData(
            raw.description,
            raw.notes,
            Array.isArray(raw.tags) ? raw.tags : [],
            raw.bgColor,
            raw.textColor,
            raw.expanded,
            raw // Treat rest as custom data? Or just specific fields? For now, we mix.
        );
    }

    public toDTO(): any {
        return {
            description: this.description,
            notes: this.notes,
            tags: [...this.tags],
            expanded: this.expanded,
            ...this.customData
        };
    }
}
