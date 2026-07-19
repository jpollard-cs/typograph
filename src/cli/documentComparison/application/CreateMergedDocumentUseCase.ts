import { serializeDocument } from '../../../core/document'

import type { CreateOnlyDocumentArtifactRepository } from './ports'
import type { TTypographDocument } from '../../../core/document'

export class CreateMergedDocumentUseCase {
  constructor(private readonly artifacts: CreateOnlyDocumentArtifactRepository) {}

  async execute({
    document,
    outputPath,
  }: {
    readonly document: TTypographDocument
    readonly outputPath: string
  }) {
    return this.artifacts.createArtifact({
      content: serializeDocument(document),
      filePath: outputPath,
    })
  }
}
