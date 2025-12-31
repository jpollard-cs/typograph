import { generateId } from './IdGenerator';
import { Result } from './Result';

export abstract class EntityId {
    constructor(protected readonly value: string) {
        if (!value) {
            throw new Error('EntityId must have a value');
        }
    }

    toString(): string {
        return this.value;
    }

    equals(other: EntityId): boolean {
        if (other === null || other === undefined) {
            return false;
        }
        if (!(other instanceof EntityId)) {
            return false;
        }
        if (this.constructor !== other.constructor) {
            return false;
        }
        return this.value === other.value;
    }
}

export class GraphId extends EntityId {
    private constructor(id: string) {
        super(id);
    }

    static create(): GraphId {
        return new GraphId(generateId('graph_'));
    }

    static fromString(id: string): Result<GraphId> {
        if (!id) return Result.fail('GraphId cannot be empty');
        return Result.ok(new GraphId(id));
    }
}

export class NodeId extends EntityId {
    private constructor(id: string) {
        super(id);
    }

    static create(): NodeId {
        return new NodeId(generateId('node_'));
    }

    static fromString(id: string): Result<NodeId> {
        if (!id) return Result.fail('NodeId cannot be empty');
        return Result.ok(new NodeId(id));
    }
}

export class UserId extends EntityId {
    private constructor(id: string) {
        super(id);
    }

    static create(): UserId {
        return new UserId(generateId('user_'));
    }

    static fromString(id: string): Result<UserId> {
        if (!id) return Result.fail('UserId cannot be empty');
        return Result.ok(new UserId(id));
    }
}

export class EdgeId extends EntityId {
    private constructor(id: string) {
        super(id);
    }

    static create(): EdgeId {
        return new EdgeId(generateId('edge_'));
    }

    static fromString(id: string): Result<EdgeId> {
        if (!id) return Result.fail('EdgeId cannot be empty');
        return Result.ok(new EdgeId(id));
    }
}
