import { MISSING, type JsonObject, type JsonSlot } from './json'

import type { JsonValue } from '../../../core/typeSystem/schemas'

export function collectionValues(value: JsonSlot): JsonValue[] | undefined {
  if (value === MISSING) return []
  return Array.isArray(value) ? value : undefined
}

export function mapEntitiesByKey(
  values: readonly JsonValue[],
  keyField: 'id' | 'type'
): Map<string, JsonObject> {
  return new Map(
    values.map((value) => {
      const entity = value as JsonObject
      return [entity[keyField] as string, entity]
    })
  )
}

export function orderedEntityIds(
  keyField: 'id' | 'type',
  ...collections: readonly JsonValue[][]
): string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  collections.forEach((collection) => {
    collection.forEach((value) => {
      const id = (value as JsonObject)[keyField] as string
      if (!seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    })
  })
  return ids
}
