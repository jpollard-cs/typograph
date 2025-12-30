import { IGraphRepository } from '../../../domain/repositories/IGraphRepository';
import { Result } from '../../../domain/shared/Result';

interface SaveDiagramDTO {
    documentId: string;
    userId?: string;
}

export class SaveDiagramUseCase {
    constructor(
        private graphRepo: IGraphRepository
    ) { }

    async execute(request: SaveDiagramDTO): Promise<Result<void>> {
        // Fetch the document
        const docResult = await this.graphRepo.findById(request.documentId);
        if (docResult.isFailure()) {
            return Result.fail(docResult.getError());
        }

        const doc = docResult.getValue();
        if (!doc) {
            return Result.fail('Document not found');
        }

        if (doc.nodes.length === 0) {
            return Result.fail('Cannot save empty diagram');
        }

        // Save
        const saveResult = await this.graphRepo.save(doc);
        if (saveResult.isFailure()) {
            return Result.fail(saveResult.getError());
        }

        return Result.ok();
    }
}
