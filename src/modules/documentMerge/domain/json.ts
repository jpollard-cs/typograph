import type { JsonValue } from '../../../core/typeSystem/schemas'

export const MISSING = Symbol('missing-json-value')
export type JsonSlot = JsonValue | typeof MISSING
export type JsonObject = { [key: string]: JsonValue }

export function asJsonValue(value: unknown): JsonValue {
  return value as JsonValue
}

export function isJsonObject(value: JsonSlot): value is JsonObject {
  return value !== MISSING && value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function cloneJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(cloneJsonValue)
  if (value === null || typeof value !== 'object') return value

  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, cloneJsonValue(child)])
  )
}

function sortJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortJsonValue)
  if (value === null || typeof value !== 'object') return value

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sortJsonValue(value[key])])
  )
}

export function canonicalJsonString(value: JsonValue): string {
  return JSON.stringify(sortJsonValue(value))
}

export function jsonValuesEqual(left: JsonSlot, right: JsonSlot): boolean {
  if (left === MISSING || right === MISSING) return left === right
  if (Object.is(left, right)) return true
  if (typeof left !== typeof right || left === null || right === null) return false

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
    return left.every((value, index) => jsonValuesEqual(value, right[index]))
  }

  if (typeof left !== 'object' || typeof right !== 'object') return false
  const leftKeys = Object.keys(left).sort()
  const rightKeys = Object.keys(right).sort()
  if (!jsonValuesEqual(asJsonValue(leftKeys), asJsonValue(rightKeys))) return false
  return leftKeys.every((key) => jsonValuesEqual(left[key], right[key]))
}

export function valueAt(object: JsonObject, key: string): JsonSlot {
  return Object.hasOwn(object, key) ? object[key] : MISSING
}

export function withoutKeys(object: JsonObject, keys: ReadonlySet<string>): JsonObject {
  return Object.fromEntries(Object.entries(object).filter(([key]) => !keys.has(key)))
}
