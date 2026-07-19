import { mergeTypographDocuments } from '../../../modules/documentMerge'
import { failure, success, type UseCaseResult } from '../../shared/application/result'

import type { DocumentComparisonFileFailure, DocumentSourceReader } from './ports'
import type { DocumentMergePolicy, MergeDocumentResult } from '../../../modules/documentMerge'
import type { MergeInputEvidence } from '../domain/mergeReviewReport'

export interface DocumentMergeClassification {
  readonly inputs: MergeInputEvidence
  readonly result: MergeDocumentResult
}

export class ClassifyDocumentMergeUseCase {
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
    basePath,
    oursPath,
    theirsPath,
  }: {
    readonly basePath: string
    readonly oursPath: string
    readonly theirsPath: string
  }): Promise<
    UseCaseResult<DocumentMergeClassification, readonly DocumentComparisonFileFailure[]>
  > {
    const [base, ours, theirs] = await Promise.all([
      this.reader.readDocumentSource({ filePath: basePath }),
      this.reader.readDocumentSource({ filePath: oursPath }),
      this.reader.readDocumentSource({ filePath: theirsPath }),
    ])
    if (!base.ok || !ours.ok || !theirs.ok) {
      return failure([
        ...(base.ok ? [] : [base.error]),
        ...(ours.ok ? [] : [ours.error]),
        ...(theirs.ok ? [] : [theirs.error]),
      ])
    }

    return success({
      inputs: {
        base: { filePath: base.value.filePath, sha256: base.value.sha256 },
        ours: { filePath: ours.value.filePath, sha256: ours.value.sha256 },
        theirs: { filePath: theirs.value.filePath, sha256: theirs.value.sha256 },
      },
      result: mergeTypographDocuments({
        base: base.value.value,
        ours: ours.value.value,
        policy: this.policy,
        theirs: theirs.value.value,
      }),
    })
  }
}
