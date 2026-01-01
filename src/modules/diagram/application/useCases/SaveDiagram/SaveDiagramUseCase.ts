import { GraphDocument } from '../../../domain/models/GraphDocument'
import { IGraphRepository } from '../../../domain/repositories/IGraphRepository'
import { DomainError, DomainErrors } from '../../../domain/shared/DomainError'
import { Result } from '../../../domain/shared/Result'

interface SaveDiagramDTO {
  document: GraphDocument
}

export class SaveDiagramUseCase {
  constructor(private graphRepo: IGraphRepository) {}

  async execute(request: SaveDiagramDTO): Promise<Result<void, DomainError>> {
    if (request.document.nodes.length === 0) {
      return Result.fail(DomainErrors.emptyDiagram())
    }

    // Save
    const saveResult = await this.graphRepo.save(request.document)
    if (saveResult.isFailure()) {
      return Result.fail(saveResult.getError())
    }

    return Result.ok()
  }
}
