export {
  CORE_DOCUMENT_MERGE_POLICY,
  type DocumentMergePolicy,
  type EntityCollectionPolicy,
} from './domain/collectionPolicies'
export {
  diffTypographDocuments,
  type DiffTypographDocumentsRequest,
} from './application/diffTypographDocuments'
export {
  mergeTypographDocuments,
  type MergeTypographDocumentsRequest,
} from './application/mergeTypographDocuments'
export { MAX_MERGE_CONFLICTS } from './domain/mergeCanonicalDocuments'
export { GROUPED_LAYOUT_FRACTION, MIN_GROUPED_LAYOUT_NODES } from './domain/mergeAnalysis'
export { MAX_MERGE_ENTITIES } from './domain/documentIntegrity'
export { MAX_MERGE_JSON_DEPTH, MAX_MERGE_JSON_VALUES } from './domain/jsonComplexity'
export type {
  DiffDocumentResult,
  DocumentChange,
  DocumentInputError,
  DocumentInputErrorCode,
  DocumentInputIssue,
  DocumentInputName,
  EdgeTopology,
  EntityMergeConflict,
  InvariantMergeConflict,
  LayoutMergeConflict,
  MarkdownMergeConflict,
  MarkdownMergeHunk,
  MergeConflict,
  MergeDocumentResult,
  MergeEntityKind,
  MergeNotice,
  MergeValueState,
  OrderedArrayMergeConflict,
  TopologyMergeConflict,
  ValueMergeConflict,
  ValueResolution,
} from './domain/types'
