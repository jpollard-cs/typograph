import { isForbiddenJsonObjectKey } from '../../../core/json/jsonSafety'
import { MAX_MERGE_JSON_DEPTH, MAX_MERGE_JSON_VALUES } from '../domain/jsonComplexity'
import { formatDocumentPath, type DocumentPath } from '../domain/path'

import type { DocumentInputIssue } from '../domain/types'

interface PendingValue {
  readonly depth: number
  readonly path: DocumentPath
  readonly value: unknown
}

function issue(path: DocumentPath, message: string): DocumentInputIssue {
  return { message, path: formatDocumentPath(path) }
}

function arrayChildren(value: unknown[], path: DocumentPath): PendingValue[] | DocumentInputIssue {
  const enumerableKeys = Object.keys(value)
  if (enumerableKeys.some((key) => !/^(0|[1-9]\d*)$/.test(key))) {
    return issue(path, 'JSON arrays must not contain named properties')
  }

  const children: PendingValue[] = []
  for (let index = value.length - 1; index >= 0; index -= 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
    if (!descriptor || !('value' in descriptor)) {
      return issue([...path, String(index)], 'JSON arrays must not contain holes or accessors')
    }
    children.push({ depth: 0, path: [...path, String(index)], value: descriptor.value })
  }
  return children
}

function objectChildren(
  value: Record<string, unknown>,
  path: DocumentPath
): PendingValue[] | DocumentInputIssue {
  const symbolKey = Reflect.ownKeys(value).find((key) => typeof key === 'symbol')
  if (symbolKey) return issue(path, 'JSON objects must not contain symbol keys')

  const descriptors = Object.getOwnPropertyDescriptors(value)
  const keys = Object.keys(descriptors).sort().reverse()
  const children: PendingValue[] = []
  for (const key of keys) {
    if (isForbiddenJsonObjectKey(key)) {
      return issue([...path, key], `JSON object key '${key}' is forbidden`)
    }
    const descriptor = descriptors[key]
    if (!descriptor.enumerable || !('value' in descriptor)) {
      return issue([...path, key], 'JSON object properties must be enumerable data values')
    }
    children.push({ depth: 0, path: [...path, key], value: descriptor.value })
  }
  return children
}

export function validateJsonInput(value: unknown): DocumentInputIssue[] {
  const pending: PendingValue[] = [{ depth: 0, path: [], value }]
  const seen = new WeakSet<object>()
  const issues: DocumentInputIssue[] = []
  let values = 0

  while (pending.length > 0 && issues.length < 32) {
    const current = pending.pop()!
    values += 1
    if (values > MAX_MERGE_JSON_VALUES) {
      issues.push(issue(current.path, `JSON input exceeds ${MAX_MERGE_JSON_VALUES} values`))
      break
    }
    if (current.depth > MAX_MERGE_JSON_DEPTH) {
      issues.push(
        issue(current.path, `JSON input exceeds the maximum depth of ${MAX_MERGE_JSON_DEPTH}`)
      )
      continue
    }

    const type = typeof current.value
    if (
      current.value === null ||
      type === 'string' ||
      type === 'boolean' ||
      (type === 'number' && Number.isFinite(current.value))
    ) {
      continue
    }
    if (type !== 'object') {
      issues.push(issue(current.path, `Value of type '${type}' is not valid JSON`))
      continue
    }

    const object = current.value as object
    if (seen.has(object)) {
      issues.push(issue(current.path, 'JSON input must be a tree without cyclic or shared objects'))
      continue
    }
    seen.add(object)

    let children: PendingValue[] | DocumentInputIssue
    if (Array.isArray(object)) {
      if (Reflect.getPrototypeOf(object) !== Array.prototype) {
        issues.push(issue(current.path, 'JSON arrays must use the standard array prototype'))
        continue
      }
      children = arrayChildren(object, current.path)
    } else {
      const prototype = Reflect.getPrototypeOf(object)
      if (prototype !== Object.prototype && prototype !== null) {
        issues.push(issue(current.path, 'JSON objects must use a plain or null prototype'))
        continue
      }
      children = objectChildren(object as Record<string, unknown>, current.path)
    }

    if (!Array.isArray(children)) {
      issues.push(children)
      continue
    }
    children.forEach((child) => pending.push({ ...child, depth: current.depth + 1 }))
  }

  return issues
}
