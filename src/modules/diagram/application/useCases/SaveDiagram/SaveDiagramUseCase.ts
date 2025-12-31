import { IGraphRepository } from '../../../domain/repositories/IGraphRepository';
import { Result } from '../../../domain/shared/Result';
import { GraphDocument } from '../../../domain/models/GraphDocument';

interface SaveDiagramDTO {
    document: GraphDocument;
}

export class SaveDiagramUseCase {
    constructor(
        private graphRepo: IGraphRepository
    ) { }

    async execute(request: SaveDiagramDTO): Promise<Result<void>> {
        if (request.document.nodes.length === 0) {
            return Result.fail('Cannot save empty diagram');
        }

        // Save
        const saveResult = await this.graphRepo.save(request.document);
        if (saveResult.isFailure()) {
            return Result.fail(saveResult.getError());
        }

        return Result.ok();
    }
}
