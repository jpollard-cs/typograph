import type { TTypographDocument } from '../../../core/document'
import type { JsonValue } from '../../../core/typeSystem/schemas'

export type DocumentInputName = 'after' | 'base' | 'before' | 'merge' | 'ours' | 'theirs'

export type DocumentInputErrorCode =
  'invalid-aggregate' | 'invalid-document' | 'merge-limit-exceeded'

export interface DocumentInputIssue {
  readonly message: string
  readonly path: string
}

export interface DocumentInputError {
  readonly code: DocumentInputErrorCode
  readonly input: DocumentInputName
  readonly issues: readonly DocumentInputIssue[]
  readonly message: string
}

export type MergeValueState =
  { readonly exists: false } | { readonly exists: true; readonly value: JsonValue }

export type ValueResolution = 'base' | 'custom' | 'ours' | 'theirs'

interface MergeConflictBase {
  readonly id: string
  readonly message: string
  readonly path: string
}

export interface ValueMergeConflict extends MergeConflictBase {
  readonly base: MergeValueState
  readonly kind: 'value'
  readonly ours: MergeValueState
  readonly reason: 'concurrent-add' | 'delete-edit' | 'divergent-change'
  readonly resolutions: readonly ValueResolution[]
  readonly theirs: MergeValueState
}

export interface OrderedArrayMergeConflict extends MergeConflictBase {
  readonly base: MergeValueState
  readonly kind: 'ordered-array'
  readonly ours: MergeValueState
  readonly resolutions: readonly ValueResolution[]
  readonly theirs: MergeValueState
}

export interface MarkdownMergeHunk {
  readonly lineCount: number
  readonly startLine: number
  readonly text: string
}

export interface MarkdownMergeConflict extends MergeConflictBase {
  readonly base: MarkdownMergeHunk
  readonly kind: 'markdown'
  readonly ours: MarkdownMergeHunk
  readonly reason: 'overlapping-edit'
  readonly resolutions: readonly ValueResolution[]
  readonly theirs: MarkdownMergeHunk
}

export type MergeEntityKind = 'edge' | 'node' | 'node-type' | 'type-dependency'

export interface EntityMergeConflict extends MergeConflictBase {
  readonly base: MergeValueState
  readonly entityId: string
  readonly entityKind: MergeEntityKind
  readonly kind: 'entity'
  readonly ours: MergeValueState
  readonly reason: 'concurrent-add' | 'delete-edit' | 'divergent-change'
  readonly resolutions: readonly ValueResolution[]
  readonly theirs: MergeValueState
}

export interface EdgeTopology {
  readonly source: MergeValueState
  readonly sourceHandle: MergeValueState
  readonly target: MergeValueState
  readonly targetHandle: MergeValueState
}

export interface TopologyMergeConflict extends MergeConflictBase {
  readonly base: EdgeTopology
  readonly edgeId: string
  readonly kind: 'topology'
  readonly ours: EdgeTopology
  readonly resolutions: readonly ValueResolution[]
  readonly theirs: EdgeTopology
}

export interface LayoutMergeConflict extends MergeConflictBase {
  readonly kind: 'layout'
  readonly nodeIds: readonly string[]
  readonly resolutions: readonly ('ours' | 'theirs' | 'recompute' | 'manual')[]
}

export interface InvariantMergeConflict extends MergeConflictBase {
  readonly code: string
  readonly kind: 'invariant'
  readonly resolutions: readonly ['manual']
}

export type MergeConflict =
  | EntityMergeConflict
  | InvariantMergeConflict
  | LayoutMergeConflict
  | MarkdownMergeConflict
  | OrderedArrayMergeConflict
  | TopologyMergeConflict
  | ValueMergeConflict

export type MergeNotice =
  | {
      readonly code: 'candidate-schema-fallback'
      readonly issues: readonly DocumentInputIssue[]
      readonly message: string
    }
  | {
      readonly code: 'duplicate-equivalent-edge'
      readonly edgeIds: readonly string[]
      readonly message: string
    }
  | {
      readonly branch: 'ours' | 'theirs'
      readonly code: 'minimum-runtime-increased'
      readonly message: string
      readonly version: string
    }

export type MergeDocumentResult =
  | {
      readonly document: TTypographDocument
      readonly notices: readonly MergeNotice[]
      readonly status: 'merged'
    }
  | {
      readonly candidate: TTypographDocument
      readonly conflicts: readonly MergeConflict[]
      readonly notices: readonly MergeNotice[]
      readonly status: 'needs-review'
    }
  | {
      readonly errors: readonly DocumentInputError[]
      readonly status: 'rejected'
    }

export type DocumentChange =
  | { readonly kind: 'added'; readonly path: string; readonly value: JsonValue }
  | { readonly kind: 'removed'; readonly path: string; readonly value: JsonValue }
  | {
      readonly after: JsonValue
      readonly before: JsonValue
      readonly kind: 'changed'
      readonly path: string
    }

export type DiffDocumentResult =
  | { readonly changes: readonly []; readonly status: 'identical' }
  | { readonly changes: readonly DocumentChange[]; readonly status: 'different' }
  | { readonly errors: readonly DocumentInputError[]; readonly status: 'rejected' }
