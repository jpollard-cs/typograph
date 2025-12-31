import { Result } from '../shared/Result';
import { GraphDocument } from '../models/GraphDocument';
import { GraphId, UserId } from '../shared/EntityId';
import { DomainError } from '../shared/DomainError';

export interface IGraphRepository {
    save(doc: GraphDocument): Promise<Result<void, DomainError>>;
    findById(id: GraphId | string): Promise<Result<GraphDocument | null, DomainError>>;
    findByUserId(userId: UserId | string): Promise<Result<GraphDocument[], DomainError>>;
    delete(id: GraphId | string): Promise<Result<void, DomainError>>;
    listRecent(limit: number): Promise<Result<GraphDocument[], DomainError>>;
}
