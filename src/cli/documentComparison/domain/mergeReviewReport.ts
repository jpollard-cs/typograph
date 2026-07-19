import type { MergeDocumentResult } from '../../../modules/documentMerge'

export const MERGE_REVIEW_REPORT_KIND = 'typograph.merge-report' as const
export const MERGE_REVIEW_REPORT_SCHEMA_VERSION = '1.0.0' as const

export type NeedsReviewMergeResult = Extract<MergeDocumentResult, { status: 'needs-review' }>

export interface DocumentInputEvidence {
  readonly filePath: string
  readonly sha256: string
}

export interface MergeInputEvidence {
  readonly base: DocumentInputEvidence
  readonly ours: DocumentInputEvidence
  readonly theirs: DocumentInputEvidence
}

export interface MergeReviewReport {
  readonly createdWith: string
  readonly inputs: MergeInputEvidence
  readonly kind: typeof MERGE_REVIEW_REPORT_KIND
  readonly result: NeedsReviewMergeResult
  readonly schemaVersion: typeof MERGE_REVIEW_REPORT_SCHEMA_VERSION
}

export function createMergeReviewReport({
  classification,
  runtimeVersion,
}: {
  readonly classification: {
    readonly inputs: MergeInputEvidence
    readonly result: NeedsReviewMergeResult
  }
  readonly runtimeVersion: string
}): MergeReviewReport {
  return {
    createdWith: runtimeVersion,
    inputs: classification.inputs,
    kind: MERGE_REVIEW_REPORT_KIND,
    result: classification.result,
    schemaVersion: MERGE_REVIEW_REPORT_SCHEMA_VERSION,
  }
}

export function serializeMergeReviewReport(report: MergeReviewReport): string {
  return `${JSON.stringify(report, null, 2)}\n`
}
