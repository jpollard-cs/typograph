import { readShareQueryParams } from './shareLink'

/**
 * True when the location search includes a document share `url` param.
 * Used at boot so remote shares win over IndexedDB / local hydrate.
 */
export function hasRemoteShareDocumentUrl(
  search: string | URLSearchParams | null | undefined
): boolean {
  return Boolean(readShareQueryParams(search).url?.trim())
}

/**
 * Decide whether canvas React Flow nodes are in sync with the domain document
 * enough to apply share focus (selection / scroll). Stale RF state after a
 * remote replace must not be treated as ready.
 */
export function areFlowNodesSyncedWithDocument(options: {
  readonly documentNodeIds: readonly string[]
  readonly flowNodeIds: readonly string[]
  /** When set, require this id to appear in both sets before applying focus. */
  readonly requiredNodeId?: string | null
}): boolean {
  const { documentNodeIds, flowNodeIds, requiredNodeId } = options
  if (documentNodeIds.length === 0) {
    return flowNodeIds.length === 0
  }
  if (flowNodeIds.length === 0) {
    return false
  }

  const flowIds = new Set(flowNodeIds)
  if (requiredNodeId) {
    return documentNodeIds.includes(requiredNodeId) && flowIds.has(requiredNodeId)
  }

  // Without a focus target, require the full id set to match (order-insensitive).
  if (flowNodeIds.length !== documentNodeIds.length) {
    return false
  }
  return documentNodeIds.every((id) => flowIds.has(id))
}
