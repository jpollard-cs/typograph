import { generateId } from './IdGenerator';
import { Result } from './Result';
import { DomainError, DomainErrors } from './DomainError';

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

    static fromString(id: string): Result<GraphId, DomainError> {
        if (!id) return Result.fail(DomainErrors.invalidFormat('GraphId', 'non-empty string', id || '(empty)'));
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

    static fromString(id: string): Result<NodeId, DomainError> {
        if (!id) return Result.fail(DomainErrors.invalidFormat('NodeId', 'non-empty string', id || '(empty)'));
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

    static fromString(id: string): Result<UserId, DomainError> {
        if (!id) return Result.fail(DomainErrors.invalidFormat('UserId', 'non-empty string', id || '(empty)'));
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

    static fromString(id: string): Result<EdgeId, DomainError> {
        if (!id) return Result.fail(DomainErrors.invalidFormat('EdgeId', 'non-empty string', id || '(empty)'));
        return Result.ok(new EdgeId(id));
    }
}
