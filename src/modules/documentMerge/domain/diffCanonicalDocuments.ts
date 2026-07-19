import { EDGE_ENDPOINT_KEYS, edgeTopologyObject } from './edgeTopology'
import { collectionValues, mapEntitiesByKey } from './entityCollections'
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
import { childPath, formatDocumentPath, type DocumentPath } from './path'

import type { DocumentMergePolicy } from './collectionPolicies'
import type { DocumentChange } from './types'
import type { TTypographDocument } from '../../../core/document'
import type { JsonValue } from '../../../core/typeSystem/schemas'

interface DiffCanonicalDocumentsRequest {
  readonly after: TTypographDocument
  readonly before: TTypographDocument
  readonly policy: DocumentMergePolicy
}

class DocumentDiffSession {
  private readonly changes: DocumentChange[] = []

  constructor(private readonly request: DiffCanonicalDocumentsRequest) {}

  diff(): DocumentChange[] {
    this.diffValue([], asJsonValue(this.request.before), asJsonValue(this.request.after))
    return this.changes
  }

  private diffValue(path: DocumentPath, before: JsonSlot, after: JsonSlot): void {
    if (jsonValuesEqual(before, after)) return

    const policy = this.request.policy.entityCollection(path)
    const beforeCollection = collectionValues(before)
    const afterCollection = collectionValues(after)
    if (policy && beforeCollection && afterCollection) {
      this.diffEntityCollection(
        path,
        policy.keyField,
        policy.entityKind,
        policy.merge,
        beforeCollection,
        afterCollection
      )
      return
    }

    if (before === MISSING) {
      this.changes.push({
        kind: 'added',
        path: formatDocumentPath(path),
        value: cloneJsonValue(after as JsonValue),
      })
      return
    }
    if (after === MISSING) {
      this.changes.push({
        kind: 'removed',
        path: formatDocumentPath(path),
        value: cloneJsonValue(before),
      })
      return
    }

    if (this.request.policy.value(path) === 'atomic') {
      this.addChanged(path, before, after)
      return
    }

    if (isJsonObject(before) && isJsonObject(after)) {
      const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
      keys.forEach((key) =>
        this.diffValue(childPath(path, key), valueAt(before, key), valueAt(after, key))
      )
      return
    }

    this.addChanged(path, before, after)
  }

  private diffEntityCollection(
    path: DocumentPath,
    keyField: 'id' | 'type',
    entityKind: 'edge' | 'node' | 'node-type' | 'type-dependency',
    mergePolicy: 'atomic' | 'recursive',
    beforeValues: JsonValue[],
    afterValues: JsonValue[]
  ): void {
    const before = mapEntitiesByKey(beforeValues, keyField)
    const after = mapEntitiesByKey(afterValues, keyField)
    const ids = [...before.keys(), ...[...after.keys()].filter((id) => !before.has(id))]

    ids.forEach((id) => {
      const beforeEntity = before.get(id) ?? MISSING
      const afterEntity = after.get(id) ?? MISSING
      const entityPath = childPath(path, id)
      if (jsonValuesEqual(beforeEntity, afterEntity)) return
      if (beforeEntity === MISSING || afterEntity === MISSING) {
        this.diffValue(entityPath, beforeEntity, afterEntity)
        return
      }
      if (mergePolicy === 'atomic') {
        this.addChanged(entityPath, beforeEntity, afterEntity)
        return
      }
      if (entityKind === 'edge') {
        this.diffEdge(entityPath, beforeEntity, afterEntity)
        return
      }
      this.diffValue(entityPath, beforeEntity, afterEntity)
    })
  }

  private diffEdge(path: DocumentPath, before: JsonObject, after: JsonObject): void {
    const beforeTopology = edgeTopologyObject(before)
    const afterTopology = edgeTopologyObject(after)
    if (!jsonValuesEqual(beforeTopology, afterTopology)) {
      this.addChanged(childPath(path, 'endpoints'), beforeTopology, afterTopology)
    }
    this.diffValue(
      path,
      withoutKeys(before, EDGE_ENDPOINT_KEYS),
      withoutKeys(after, EDGE_ENDPOINT_KEYS)
    )
  }

  private addChanged(path: DocumentPath, before: JsonValue, after: JsonValue): void {
    this.changes.push({
      after: cloneJsonValue(after),
      before: cloneJsonValue(before),
      kind: 'changed',
      path: formatDocumentPath(path),
    })
  }
}

export function diffCanonicalDocuments(request: DiffCanonicalDocumentsRequest): DocumentChange[] {
  return new DocumentDiffSession(request).diff()
}
