import { formatDocumentPath, type DocumentPath } from './path'

import type { DocumentInputIssue } from './types'
import type { JsonValue } from '../../../core/typeSystem/schemas'

export const MAX_MERGE_JSON_DEPTH = 128
export const MAX_MERGE_JSON_VALUES = 1_000_000

interface PendingJsonValue {
  readonly depth: number
  readonly path: DocumentPath
  readonly value: JsonValue
}

export function validateJsonComplexity({
  maxDepth,
  maxValues,
  value,
}: {
  readonly maxDepth: number
  readonly maxValues: number
  readonly value: JsonValue
}): DocumentInputIssue[] {
  const pending: PendingJsonValue[] = [{ depth: 0, path: [], value }]
  const issues: DocumentInputIssue[] = []
  let values = 0

  while (pending.length > 0 && issues.length < 32) {
    const current = pending.pop()
    if (!current) break

    values += 1
    if (values > maxValues) {
      issues.push({
        message: `JSON value exceeds the maximum of ${maxValues} values`,
        path: formatDocumentPath(current.path),
      })
      break
    }
    if (current.depth > maxDepth) {
      issues.push({
        message: `JSON value exceeds the maximum depth of ${maxDepth}`,
        path: formatDocumentPath(current.path),
      })
      continue
    }

    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        pending.push({
          depth: current.depth + 1,
          path: [...current.path, String(index)],
          value: current.value[index],
        })
      }
      continue
    }
    if (current.value === null || typeof current.value !== 'object') continue

    const object = current.value
    Object.keys(object)
      .sort()
      .reverse()
      .forEach((key) => {
        pending.push({
          depth: current.depth + 1,
          path: [...current.path, key],
          value: object[key],
        })
      })
  }

  return issues
}
