import { diffTypographDocuments } from '../../../modules/documentMerge'
import { failure, success, type UseCaseResult } from '../../shared/application/result'

import type { DocumentComparisonFileFailure, DocumentSource, DocumentSourceReader } from './ports'
import type { DocumentMergePolicy, DiffDocumentResult } from '../../../modules/documentMerge'

export interface DocumentDiffClassification {
  readonly inputs: {
    readonly after: Pick<DocumentSource, 'filePath' | 'sha256'>
    readonly before: Pick<DocumentSource, 'filePath' | 'sha256'>
  }
  readonly result: DiffDocumentResult
}

export class DiffDocumentsUseCase {
  private readonly policy: DocumentMergePolicy
  private readonly reader: DocumentSourceReader

  constructor({
    policy,
    reader,
  }: {
    readonly policy: DocumentMergePolicy
    readonly reader: DocumentSourceReader
  }) {
    this.policy = policy
    this.reader = reader
  }

  async execute({
    afterPath,
    beforePath,
  }: {
    readonly afterPath: string
    readonly beforePath: string
  }): Promise<UseCaseResult<DocumentDiffClassification, readonly DocumentComparisonFileFailure[]>> {
    const [before, after] = await Promise.all([
      this.reader.readDocumentSource({ filePath: beforePath }),
      this.reader.readDocumentSource({ filePath: afterPath }),
    ])
    if (!before.ok || !after.ok) {
      return failure([...(before.ok ? [] : [before.error]), ...(after.ok ? [] : [after.error])])
    }

    return success({
      inputs: {
        after: { filePath: after.value.filePath, sha256: after.value.sha256 },
        before: { filePath: before.value.filePath, sha256: before.value.sha256 },
      },
      result: diffTypographDocuments({
        after: after.value.value,
        before: before.value.value,
        policy: this.policy,
      }),
    })
  }
}
