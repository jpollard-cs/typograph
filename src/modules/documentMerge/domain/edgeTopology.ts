import {
  MISSING,
  cloneJsonValue,
  valueAt,
  withoutKeys,
  type JsonObject,
  type JsonSlot,
} from './json'

import type { EdgeTopology, MergeValueState } from './types'

export const EDGE_ENDPOINT_KEYS: ReadonlySet<string> = new Set([
  'source',
  'sourceHandle',
  'target',
  'targetHandle',
])

function valueState(value: JsonSlot): MergeValueState {
  return value === MISSING ? { exists: false } : { exists: true, value: cloneJsonValue(value) }
}

export function edgeTopologyObject(edge: JsonObject): JsonObject {
  return Object.fromEntries(Object.entries(edge).filter(([key]) => EDGE_ENDPOINT_KEYS.has(key)))
}

export function edgeTopologyState(edge: JsonObject): EdgeTopology {
  return {
    source: valueState(valueAt(edge, 'source')),
    sourceHandle: valueState(valueAt(edge, 'sourceHandle')),
    target: valueState(valueAt(edge, 'target')),
    targetHandle: valueState(valueAt(edge, 'targetHandle')),
  }
}

export function applyEdgeTopology(edge: JsonObject, topology: JsonObject): JsonObject {
  const merged = withoutKeys(edge, EDGE_ENDPOINT_KEYS)
  Object.entries(topology).forEach(([key, value]) => {
    merged[key] = cloneJsonValue(value)
  })
  return merged
}
