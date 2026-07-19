import { validateDocumentIntegrity } from './documentIntegrity'
import {
  EDGE_ENDPOINT_KEYS,
  applyEdgeTopology,
  edgeTopologyObject,
  edgeTopologyState,
} from './edgeTopology'
import { collectionValues, mapEntitiesByKey, orderedEntityIds } from './entityCollections'
import {
  MISSING,
  asJsonValue,
  cloneJsonValue,
  isJsonObject,
  jsonValuesEqual,
  valueAt,
  withoutKeys,
  type JsonObject,
  type JsonSlot,
} from './json'
import {
  MAX_MERGE_JSON_DEPTH,
  MAX_MERGE_JSON_VALUES,
  validateJsonComplexity,
} from './jsonComplexity'
import { mergeMarkdownText } from './markdownTextMerge'
import {
  duplicateEquivalentEdgeNotices,
  groupedLayoutNodeIds,
  minimumRuntimeNotices,
} from './mergeAnalysis'
import { childPath, compareUtf16, formatDocumentPath, type DocumentPath } from './path'
import { TypographDocumentSchema, type TTypographDocument } from '../../../core/document'

import type { DocumentMergePolicy } from './collectionPolicies'
import type {
  MergeConflict,
  MergeDocumentResult,
  MergeEntityKind,
  MergeNotice,
  MergeValueState,
  ValueMergeConflict,
} from './types'
import type { JsonValue } from '../../../core/typeSystem/schemas'

export const MAX_MERGE_CONFLICTS = 10_000

interface MergeCanonicalDocumentsRequest {
  readonly base: TTypographDocument
  readonly ours: TTypographDocument
  readonly policy: DocumentMergePolicy
  readonly theirs: TTypographDocument
}

type ConflictDraft<Conflict = MergeConflict> = Conflict extends MergeConflict
  ? Omit<Conflict, 'id'>
  : never

const VALUE_RESOLUTIONS = ['ours', 'theirs', 'base', 'custom'] as const

function cloneSlot(value: JsonSlot): JsonSlot {
  return value === MISSING ? MISSING : cloneJsonValue(value)
}

function valueState(value: JsonSlot): MergeValueState {
  return value === MISSING ? { exists: false } : { exists: true, value: cloneJsonValue(value) }
}

function conflictReason(
  base: JsonSlot,
  ours: JsonSlot,
  theirs: JsonSlot
): ValueMergeConflict['reason'] {
  if (base === MISSING && ours !== MISSING && theirs !== MISSING) return 'concurrent-add'
  if (base !== MISSING && (ours === MISSING || theirs === MISSING)) return 'delete-edit'
  return 'divergent-change'
}

function documentObject(document: TTypographDocument): JsonObject {
  return asJsonValue(document) as JsonObject
}

class DocumentMergeSession {
  private readonly conflicts: MergeConflict[] = []
  private readonly groupedLayoutNodes: ReadonlySet<string>
  private limitExceeded = false

  constructor(private readonly request: MergeCanonicalDocumentsRequest) {
    const groupedNodes = groupedLayoutNodeIds(request)
    this.groupedLayoutNodes = new Set(groupedNodes)
    if (groupedNodes.length > 0) {
      this.addConflict({
        kind: 'layout',
        message: `Both branches changed ${groupedNodes.length} corresponding node positions as part of substantial layout edits`,
        nodeIds: groupedNodes,
        path: '/snapshot/nodes',
        resolutions: ['ours', 'theirs', 'recompute', 'manual'],
      })
    }
  }

  merge(): MergeDocumentResult {
    const rawCandidate = this.mergeValue(
      [],
      documentObject(this.request.base),
      documentObject(this.request.ours),
      documentObject(this.request.theirs)
    )
    if (this.limitExceeded) return this.conflictLimitRejection()
    if (!isJsonObject(rawCandidate)) {
      throw new Error('Document merge produced a non-object root')
    }

    const complexityIssues = validateJsonComplexity({
      maxDepth: MAX_MERGE_JSON_DEPTH,
      maxValues: MAX_MERGE_JSON_VALUES,
      value: rawCandidate,
    })
    if (complexityIssues.length > 0) {
      return {
        errors: [
          {
            code: 'merge-limit-exceeded',
            input: 'merge',
            issues: complexityIssues,
            message: 'Merged candidate exceeds JSON complexity limits',
          },
        ],
        status: 'rejected',
      }
    }

    const notices: MergeNotice[] = minimumRuntimeNotices(this.request)
    const parsedCandidate = TypographDocumentSchema.safeParse(rawCandidate)
    let candidate: TTypographDocument

    if (parsedCandidate.success) {
      candidate = parsedCandidate.data
    } else {
      const issues = parsedCandidate.error.issues.slice(0, 32).map((issue) => ({
        message: issue.message,
        path: formatDocumentPath(issue.path.map(String)),
      }))
      issues.forEach((issue) => {
        this.addConflict({
          code: 'candidate-schema-invalid',
          kind: 'invariant',
          message: issue.message,
          path: issue.path,
          resolutions: ['manual'],
        })
      })
      candidate = this.request.ours
      notices.push({
        code: 'candidate-schema-fallback',
        issues,
        message:
          'The combined candidate violated the document schema, so the review candidate falls back to ours.',
      })
    }

    validateDocumentIntegrity(candidate).forEach((violation) => {
      this.addConflict({
        code: violation.code,
        kind: 'invariant',
        message: violation.message,
        path: violation.path,
        resolutions: ['manual'],
      })
    })
    if (this.limitExceeded) return this.conflictLimitRejection()

    notices.push(...duplicateEquivalentEdgeNotices({ base: this.request.base, candidate }))
    return this.conflicts.length === 0
      ? { document: candidate, notices, status: 'merged' }
      : { candidate, conflicts: this.conflicts, notices, status: 'needs-review' }
  }

  private conflictLimitRejection(): MergeDocumentResult {
    return {
      errors: [
        {
          code: 'merge-limit-exceeded',
          input: 'merge',
          issues: [],
          message: `Merge produced more than ${MAX_MERGE_CONFLICTS} conflicts`,
        },
      ],
      status: 'rejected',
    }
  }

  private addConflict(conflict: ConflictDraft): void {
    if (this.conflicts.length >= MAX_MERGE_CONFLICTS) {
      this.limitExceeded = true
      return
    }
    this.conflicts.push({
      ...conflict,
      id: `conflict-${String(this.conflicts.length + 1).padStart(4, '0')}`,
    })
  }

  private mergeValue(
    path: DocumentPath,
    base: JsonSlot,
    ours: JsonSlot,
    theirs: JsonSlot
  ): JsonSlot {
    const policy = this.request.policy.entityCollection(path)
    const baseCollection = collectionValues(base)
    const ourCollection = collectionValues(ours)
    const theirCollection = collectionValues(theirs)
    if (policy && baseCollection && ourCollection && theirCollection) {
      return this.mergeEntityCollection(
        path,
        policy.entityKind,
        policy.keyField,
        policy.merge,
        baseCollection,
        ourCollection,
        theirCollection
      )
    }

    const valuePolicy = this.request.policy.value(path)
    if (valuePolicy === 'atomic') {
      if (jsonValuesEqual(ours, theirs)) return cloneSlot(ours)
      if (jsonValuesEqual(ours, base)) return cloneSlot(theirs)
      if (jsonValuesEqual(theirs, base)) return cloneSlot(ours)
      if (base === MISSING || ours === MISSING || theirs === MISSING) {
        this.addValueConflict(path, base, ours, theirs)
        return cloneSlot(ours)
      }
      if (this.isGroupedLayoutPosition(path)) return cloneJsonValue(ours)
      this.addValueConflict(path, base, ours, theirs)
      return cloneJsonValue(ours)
    }

    if (isJsonObject(base) && isJsonObject(ours) && isJsonObject(theirs)) {
      return this.mergeObject(path, base, ours, theirs)
    }

    if (jsonValuesEqual(ours, theirs)) return cloneSlot(ours)
    if (jsonValuesEqual(ours, base)) return cloneSlot(theirs)
    if (jsonValuesEqual(theirs, base)) return cloneSlot(ours)

    if (base === MISSING || ours === MISSING || theirs === MISSING) {
      this.addValueConflict(path, base, ours, theirs)
      return cloneSlot(ours)
    }

    if (valuePolicy === 'markdown-lines') {
      if (typeof base !== 'string' || typeof ours !== 'string' || typeof theirs !== 'string') {
        throw new Error(`Trusted Markdown path contained a non-string value`)
      }
      return this.mergeMarkdown(path, base, ours, theirs)
    }

    if (Array.isArray(base) && Array.isArray(ours) && Array.isArray(theirs)) {
      this.addConflict({
        base: valueState(base),
        kind: 'ordered-array',
        message: `Both branches changed the ordered array at ${formatDocumentPath(path)}`,
        ours: valueState(ours),
        path: formatDocumentPath(path),
        resolutions: VALUE_RESOLUTIONS,
        theirs: valueState(theirs),
      })
      return cloneJsonValue(ours)
    }

    this.addValueConflict(path, base, ours, theirs)
    return cloneJsonValue(ours)
  }

  private mergeObject(
    path: DocumentPath,
    base: JsonObject,
    ours: JsonObject,
    theirs: JsonObject
  ): JsonObject {
    const keys = [
      ...new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]),
    ].sort(compareUtf16)
    const merged: JsonObject = {}
    keys.forEach((key) => {
      const value = this.mergeValue(
        childPath(path, key),
        valueAt(base, key),
        valueAt(ours, key),
        valueAt(theirs, key)
      )
      if (value !== MISSING) merged[key] = value
    })
    return merged
  }

  private mergeEntityCollection(
    path: DocumentPath,
    entityKind: MergeEntityKind,
    keyField: 'id' | 'type',
    mergePolicy: 'atomic' | 'recursive',
    baseValues: JsonValue[],
    ourValues: JsonValue[],
    theirValues: JsonValue[]
  ): JsonValue[] {
    const base = mapEntitiesByKey(baseValues, keyField)
    const ours = mapEntitiesByKey(ourValues, keyField)
    const theirs = mapEntitiesByKey(theirValues, keyField)
    const ids = orderedEntityIds(keyField, baseValues, ourValues, theirValues)
    const merged: JsonValue[] = []

    ids.forEach((id) => {
      const entityPath = childPath(path, id)
      const baseEntity = base.get(id) ?? MISSING
      const ourEntity = ours.get(id) ?? MISSING
      const theirEntity = theirs.get(id) ?? MISSING
      const value = this.mergeEntity(
        entityPath,
        entityKind,
        id,
        mergePolicy,
        baseEntity,
        ourEntity,
        theirEntity
      )
      if (value !== MISSING) merged.push(value)
    })

    return merged
  }

  private mergeEntity(
    path: DocumentPath,
    entityKind: MergeEntityKind,
    entityId: string,
    mergePolicy: 'atomic' | 'recursive',
    base: JsonSlot,
    ours: JsonSlot,
    theirs: JsonSlot
  ): JsonSlot {
    if (jsonValuesEqual(ours, theirs)) return cloneSlot(ours)
    if (jsonValuesEqual(ours, base)) return cloneSlot(theirs)
    if (jsonValuesEqual(theirs, base)) return cloneSlot(ours)

    if (base === MISSING || ours === MISSING || theirs === MISSING) {
      this.addEntityConflict(path, entityKind, entityId, base, ours, theirs)
      return cloneSlot(ours)
    }

    if (mergePolicy === 'atomic') {
      this.addEntityConflict(path, entityKind, entityId, base, ours, theirs)
      return cloneJsonValue(ours)
    }

    if (!isJsonObject(base) || !isJsonObject(ours) || !isJsonObject(theirs)) {
      throw new Error(`Trusted ${entityKind} collection contained a non-object entity`)
    }
    if (entityKind === 'edge') return this.mergeEdge(path, entityId, base, ours, theirs)
    return this.mergeObject(path, base, ours, theirs)
  }

  private mergeEdge(
    path: DocumentPath,
    edgeId: string,
    base: JsonObject,
    ours: JsonObject,
    theirs: JsonObject
  ): JsonObject {
    const baseTopology = edgeTopologyObject(base)
    const ourTopology = edgeTopologyObject(ours)
    const theirTopology = edgeTopologyObject(theirs)
    let topology: JsonObject

    if (jsonValuesEqual(ourTopology, theirTopology)) {
      topology = ourTopology
    } else if (jsonValuesEqual(ourTopology, baseTopology)) {
      topology = theirTopology
    } else if (jsonValuesEqual(theirTopology, baseTopology)) {
      topology = ourTopology
    } else {
      this.addConflict({
        base: edgeTopologyState(base),
        edgeId,
        kind: 'topology',
        message: `Both branches changed endpoints for edge '${edgeId}'`,
        ours: edgeTopologyState(ours),
        path: formatDocumentPath([...path, 'endpoints']),
        resolutions: VALUE_RESOLUTIONS,
        theirs: edgeTopologyState(theirs),
      })
      topology = ourTopology
    }

    const merged = this.mergeObject(
      path,
      withoutKeys(base, EDGE_ENDPOINT_KEYS),
      withoutKeys(ours, EDGE_ENDPOINT_KEYS),
      withoutKeys(theirs, EDGE_ENDPOINT_KEYS)
    )
    return applyEdgeTopology(merged, topology)
  }

  private addValueConflict(
    path: DocumentPath,
    base: JsonSlot,
    ours: JsonSlot,
    theirs: JsonSlot
  ): void {
    const reason = conflictReason(base, ours, theirs)
    this.addConflict({
      base: valueState(base),
      kind: 'value',
      message: `${reason === 'delete-edit' ? 'Delete and edit conflict' : reason === 'concurrent-add' ? 'Concurrent additions differ' : 'Both branches changed the same value'} at ${formatDocumentPath(path)}`,
      ours: valueState(ours),
      path: formatDocumentPath(path),
      reason,
      resolutions: VALUE_RESOLUTIONS,
      theirs: valueState(theirs),
    })
  }

  private mergeMarkdown(path: DocumentPath, base: string, ours: string, theirs: string): string {
    const result = mergeMarkdownText({ base, ours, theirs })
    if (result.status === 'limit-exceeded') {
      this.addValueConflict(path, base, ours, theirs)
      return ours
    }

    if (result.status === 'needs-review') {
      result.conflicts.forEach((conflict) => {
        this.addConflict({
          ...conflict,
          kind: 'markdown',
          message: `Both branches changed overlapping Markdown near base line ${conflict.base.startLine} at ${formatDocumentPath(path)}`,
          path: formatDocumentPath(path),
          reason: 'overlapping-edit',
          resolutions: VALUE_RESOLUTIONS,
        })
      })
    }
    return result.markdown
  }

  private addEntityConflict(
    path: DocumentPath,
    entityKind: MergeEntityKind,
    entityId: string,
    base: JsonSlot,
    ours: JsonSlot,
    theirs: JsonSlot
  ): void {
    const reason = conflictReason(base, ours, theirs)
    this.addConflict({
      base: valueState(base),
      entityId,
      entityKind,
      kind: 'entity',
      message: `${reason === 'delete-edit' ? 'Delete and edit conflict' : reason === 'concurrent-add' ? 'Both branches added different entities' : 'Both branches changed this atomic entity'} for ${entityKind} '${entityId}'`,
      ours: valueState(ours),
      path: formatDocumentPath(path),
      reason,
      resolutions: VALUE_RESOLUTIONS,
      theirs: valueState(theirs),
    })
  }

  private isGroupedLayoutPosition(path: DocumentPath): boolean {
    return path.length === 4 && path[0] === 'snapshot' && this.groupedLayoutNodes.has(path[2])
  }
}

export function mergeCanonicalDocuments(
  request: MergeCanonicalDocumentsRequest
): MergeDocumentResult {
  return new DocumentMergeSession(request).merge()
}
