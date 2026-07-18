import type { DocumentPath } from './path'
import type { MergeEntityKind } from './types'

export interface EntityCollectionPolicy {
  readonly entityKind: MergeEntityKind
  readonly keyField: 'id' | 'type'
  readonly merge: 'atomic' | 'recursive'
}

export interface DocumentMergePolicy {
  entityCollection(path: DocumentPath): EntityCollectionPolicy | undefined
  value(path: DocumentPath): 'atomic' | 'recursive'
}

function isGraphCollection(path: DocumentPath, collection: 'edges' | 'nodes'): boolean {
  if (path.length === 2) return path[0] === 'snapshot' && path[1] === collection
  return path.length === 3 && path[0] === 'templates' && path[2] === collection
}

export function entityCollectionPolicy(path: DocumentPath): EntityCollectionPolicy | undefined {
  if (isGraphCollection(path, 'nodes')) {
    return { entityKind: 'node', keyField: 'id', merge: 'recursive' }
  }
  if (isGraphCollection(path, 'edges')) {
    return { entityKind: 'edge', keyField: 'id', merge: 'recursive' }
  }
  if (path.length === 2 && path[0] === 'configuration' && path[1] === 'nodeTypes') {
    return { entityKind: 'node-type', keyField: 'type', merge: 'recursive' }
  }
  if (path.length === 1 && path[0] === 'typeDependencies') {
    return { entityKind: 'type-dependency', keyField: 'id', merge: 'atomic' }
  }
  return undefined
}

export function isNodePositionPath(path: DocumentPath): boolean {
  return (
    (path.length === 4 &&
      path[0] === 'snapshot' &&
      path[1] === 'nodes' &&
      path[3] === 'position') ||
    (path.length === 5 && path[0] === 'templates' && path[2] === 'nodes' && path[4] === 'position')
  )
}

export const CORE_DOCUMENT_MERGE_POLICY: DocumentMergePolicy = Object.freeze({
  entityCollection: entityCollectionPolicy,
  value: (path: DocumentPath) => (isNodePositionPath(path) ? 'atomic' : 'recursive'),
})
