import { IGraphRepository } from '../../../domain/repositories/IGraphRepository';
import { GraphDocument } from '../../../domain/models/GraphDocument';
import { Result } from '../../../domain/shared/Result';
import { DomainError, DomainErrors } from '../../../domain/shared/DomainError';

interface LoadGraphDTO {
    graphId: string;
}

export class LoadGraphUseCase {
    constructor(private graphRepository: IGraphRepository) { }

    async execute(request: LoadGraphDTO): Promise<Result<GraphDocument, DomainError>> {
        try {
            const result = await this.graphRepository.findById(request.graphId);
            if (result.isFailure()) {
                return Result.fail(result.getError());
            }

            const doc = result.getValue();
            if (!doc) {
                // If not found, perhaps create a default one? 
                // For now, return a failure or specific error code.
                // Or better: Let the UI handle "Doc Not Found" -> Create New.
                return Result.fail(DomainErrors.customValidation('Graph not found'));
            }

            return Result.ok(doc);
        } catch (err: any) {
            return Result.fail(DomainErrors.internalError(`Unexpected error: ${err.message}`));
        }
    }
}
