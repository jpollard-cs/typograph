import {
  asJsonValue,
  canonicalJsonString,
  jsonValuesEqual,
  withoutKeys,
  type JsonObject,
} from './json'
import { compareUtf16 } from './path'
import { compareSemVer } from '../../../core/document/versions'

import type { MergeNotice } from './types'
import type { TTypographDocument } from '../../../core/document'
import type { JsonValue } from '../../../core/typeSystem/schemas'

export const MIN_GROUPED_LAYOUT_NODES = 4
export const GROUPED_LAYOUT_FRACTION = 0.3

const EDGE_ID_KEYS: ReadonlySet<string> = new Set(['id'])

export interface MergeDocumentVersions {
  readonly base: TTypographDocument
  readonly ours: TTypographDocument
  readonly theirs: TTypographDocument
}

function nodePositions(document: TTypographDocument): Map<string, JsonValue> {
  return new Map(document.snapshot.nodes.map((node) => [node.id, asJsonValue(node.position)]))
}

export function groupedLayoutNodeIds({ base, ours, theirs }: MergeDocumentVersions): string[] {
  const basePositions = nodePositions(base)
  const ourPositions = nodePositions(ours)
  const theirPositions = nodePositions(theirs)
  const commonIds = [...basePositions.keys()].filter(
    (id) => ourPositions.has(id) && theirPositions.has(id)
  )
  if (commonIds.length < MIN_GROUPED_LAYOUT_NODES) return []

  const oursChanged = commonIds.filter(
    (id) => !jsonValuesEqual(basePositions.get(id)!, ourPositions.get(id)!)
  )
  const theirsChanged = commonIds.filter(
    (id) => !jsonValuesEqual(basePositions.get(id)!, theirPositions.get(id)!)
  )
  const divergent = commonIds.filter(
    (id) =>
      !jsonValuesEqual(basePositions.get(id)!, ourPositions.get(id)!) &&
      !jsonValuesEqual(basePositions.get(id)!, theirPositions.get(id)!) &&
      !jsonValuesEqual(ourPositions.get(id)!, theirPositions.get(id)!)
  )
  const threshold = Math.max(
    MIN_GROUPED_LAYOUT_NODES,
    Math.ceil(commonIds.length * GROUPED_LAYOUT_FRACTION)
  )

  return oursChanged.length >= threshold &&
    theirsChanged.length >= threshold &&
    divergent.length >= threshold
    ? divergent.sort(compareUtf16)
    : []
}

export function minimumRuntimeNotices({
  base,
  ours,
  theirs,
}: MergeDocumentVersions): MergeNotice[] {
  const baseVersion = base.minimumRuntimeVersion
  const ourVersion = ours.minimumRuntimeVersion
  const theirVersion = theirs.minimumRuntimeVersion

  if (
    ourVersion !== baseVersion &&
    theirVersion === baseVersion &&
    ourVersion &&
    (!baseVersion || compareSemVer(ourVersion, baseVersion) > 0)
  ) {
    return [
      {
        branch: 'ours',
        code: 'minimum-runtime-increased',
        message: `Ours increases the minimum runtime version to ${ourVersion}`,
        version: ourVersion,
      },
    ]
  }
  if (
    theirVersion !== baseVersion &&
    ourVersion === baseVersion &&
    theirVersion &&
    (!baseVersion || compareSemVer(theirVersion, baseVersion) > 0)
  ) {
    return [
      {
        branch: 'theirs',
        code: 'minimum-runtime-increased',
        message: `Theirs increases the minimum runtime version to ${theirVersion}`,
        version: theirVersion,
      },
    ]
  }
  return []
}

function edgeSignatureGroups(document: TTypographDocument): Map<string, string[]> {
  const groups = new Map<string, string[]>()
  document.snapshot.edges.forEach((edge) => {
    const value = withoutKeys(asJsonValue(edge) as JsonObject, EDGE_ID_KEYS)
    const signature = canonicalJsonString(value)
    groups.set(signature, [...(groups.get(signature) ?? []), edge.id])
  })
  return groups
}

export function duplicateEquivalentEdgeNotices({
  base,
  candidate,
}: {
  readonly base: TTypographDocument
  readonly candidate: TTypographDocument
}): MergeNotice[] {
  const baseGroups = edgeSignatureGroups(base)
  const candidateGroups = [...edgeSignatureGroups(candidate).entries()].sort(([left], [right]) =>
    compareUtf16(left, right)
  )
  const notices: MergeNotice[] = []

  candidateGroups.forEach(([signature, edgeIds]) => {
    if (edgeIds.length > 1 && edgeIds.length > (baseGroups.get(signature)?.length ?? 0)) {
      const sortedIds = [...edgeIds].sort(compareUtf16)
      notices.push({
        code: 'duplicate-equivalent-edge',
        edgeIds: sortedIds,
        message: `Merged document contains equivalent edges with IDs ${sortedIds.join(', ')}`,
      })
    }
  })
  return notices
}
