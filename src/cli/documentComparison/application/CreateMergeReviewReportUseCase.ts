import {
  createMergeReviewReport,
  serializeMergeReviewReport,
  type NeedsReviewMergeResult,
} from '../domain/mergeReviewReport'

import type { DocumentMergeClassification } from './ClassifyDocumentMergeUseCase'
import type { CreateOnlyDocumentArtifactRepository } from './ports'

export class CreateMergeReviewReportUseCase {
  private readonly artifacts: CreateOnlyDocumentArtifactRepository
  private readonly runtimeVersion: string

  constructor({
    artifacts,
    runtimeVersion,
  }: {
    readonly artifacts: CreateOnlyDocumentArtifactRepository
    readonly runtimeVersion: string
  }) {
    this.artifacts = artifacts
    this.runtimeVersion = runtimeVersion
  }

  async execute({
    classification,
    reportPath,
  }: {
    readonly classification: DocumentMergeClassification & {
      readonly result: NeedsReviewMergeResult
    }
    readonly reportPath: string
  }) {
    const report = createMergeReviewReport({
      classification,
      runtimeVersion: this.runtimeVersion,
    })
    return this.artifacts.createArtifact({
      content: serializeMergeReviewReport(report),
      filePath: reportPath,
    })
  }
}
