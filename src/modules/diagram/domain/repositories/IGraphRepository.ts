import { Result } from '../shared/Result';
import { GraphDocument } from '../models/GraphDocument';
import { GraphId, UserId } from '../shared/EntityId';

export interface IGraphRepository {
    save(doc: GraphDocument): Promise<Result<void>>;
    findById(id: GraphId | string): Promise<Result<GraphDocument | null>>;
    findByUserId(userId: UserId | string): Promise<Result<GraphDocument[]>>;
    delete(id: GraphId | string): Promise<Result<void>>;
    listRecent(limit: number): Promise<Result<GraphDocument[]>>;
}
