import { IGraphRepository } from '../../domain/repositories/IGraphRepository';
import { Result } from '../../domain/shared/Result';
import { GraphDocument } from '../../domain/models/GraphDocument';
import { GraphDocumentMapper } from '../mappers/GraphDocumentMapper';
import { GraphId, UserId } from '../../domain/shared/EntityId';
import { GraphDoc } from '../../../../core/graphSchema';

export class LocalStorageGraphRepository implements IGraphRepository {
    private readonly STORAGE_KEY = 'diagram-manager.doc';

    async save(doc: GraphDocument): Promise<Result<void>> {
        try {
            const dto = GraphDocumentMapper.toDTO(doc);
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(dto));
            return Result.ok();
        } catch (error) {
            return Result.fail(`Failed to save: ${(error as Error).message}`);
        }
    }

    async findById(id: GraphId | string): Promise<Result<GraphDocument | null>> {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (!raw) return Result.ok(null);

            // Parse and validate with Zod schema to ensure nodes/edges/events are always arrays
            const parsed = JSON.parse(raw);
            const validation = GraphDoc.safeParse(parsed);
            
            if (!validation.success) {
                const errors = validation.error.issues.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
                return Result.fail(`Invalid document format: ${errors}`);
            }
            
            const dto = validation.data;
            const doc = GraphDocumentMapper.toDomain(dto);

            // Check ID match? For single-doc local mode, we ignore mismatch or 'current'
            // If strict: if (doc.id.toString() !== id.toString()) return Result.ok(null);

            return Result.ok(doc);
        } catch (error) {
            console.error(error);
            return Result.fail(`Failed to load: ${(error as Error).message}`);
        }
    }

    async findByUserId(userId: UserId | string): Promise<Result<GraphDocument[]>> {
        const res = await this.findById('current');
        if (res.isFailure()) return Result.fail(res.getError());
        const doc = res.getValue();
        return Result.ok(doc ? [doc] : []);
    }

    async delete(id: GraphId | string): Promise<Result<void>> {
        localStorage.removeItem(this.STORAGE_KEY);
        return Result.ok();
    }

    async listRecent(limit: number): Promise<Result<GraphDocument[]>> {
        return this.findByUserId('any');
    }
}
