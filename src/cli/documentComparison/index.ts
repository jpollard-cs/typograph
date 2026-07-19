export { ClassifyDocumentMergeUseCase } from './application/ClassifyDocumentMergeUseCase'
export { CreateMergedDocumentUseCase } from './application/CreateMergedDocumentUseCase'
export { CreateMergeReviewReportUseCase } from './application/CreateMergeReviewReportUseCase'
export { DiffDocumentsUseCase } from './application/DiffDocumentsUseCase'
export { FileSystemDocumentComparison } from './infrastructure/FileSystemDocumentComparison'
export type { DocumentComparisonFileFailure, DocumentSource } from './application/ports'
export type { DocumentDiffClassification } from './application/DiffDocumentsUseCase'
export type { DocumentMergeClassification } from './application/ClassifyDocumentMergeUseCase'
export type {
  DocumentInputEvidence,
  MergeInputEvidence,
  MergeReviewReport,
} from './domain/mergeReviewReport'
