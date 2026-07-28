import { describe, expect, it } from 'vitest'

import {
  DOCUMENT_JSON_SAFETY_LIMITS,
  MAX_DOCUMENT_FILE_BYTES,
  MAX_OPEN_TYPE_PACK_COUNT,
  MAX_OPEN_TYPE_PACKS_TOTAL_BYTES,
  MAX_TYPE_SYSTEM_FILE_BYTES,
  TYPE_SYSTEM_JSON_SAFETY_LIMITS,
  assertJsonSafety,
  assertOpenTypePackBudget,
  findJsonSafetyViolation,
  isForbiddenJsonObjectKey,
} from '../jsonSafety'

describe('jsonSafety', () => {
  it('rejects forbidden prototype-shaped keys', () => {
    for (const key of ['__proto__', 'prototype', 'constructor'] as const) {
      expect(isForbiddenJsonObjectKey(key)).toBe(true)
      const violation = findJsonSafetyViolation(
        { [key]: { polluted: true } },
        DOCUMENT_JSON_SAFETY_LIMITS
      )
      expect(violation).toMatchObject({ code: 'forbidden-key', key })
      expect(() => assertJsonSafety({ [key]: true }, DOCUMENT_JSON_SAFETY_LIMITS, 'doc')).toThrow(
        /forbidden object key/
      )
    }
  })

  it('rejects excessive nesting depth', () => {
    let nested: unknown = 'leaf'
    for (let depth = 0; depth < TYPE_SYSTEM_JSON_SAFETY_LIMITS.maxDepth + 2; depth += 1) {
      nested = { next: nested }
    }
    expect(findJsonSafetyViolation(nested, TYPE_SYSTEM_JSON_SAFETY_LIMITS)?.code).toBe('max-depth')
  })

  it('rejects excessive value counts', () => {
    const values = Array.from({ length: 10 }, (_, index) => index)
    const violation = findJsonSafetyViolation(values, { maxDepth: 8, maxValues: 5 })
    expect(violation?.code).toBe('too-many-values')
  })

  it('allows a simple happy-path object', () => {
    expect(
      findJsonSafetyViolation(
        { kind: 'ok', items: [1, 2, { nested: true }] },
        DOCUMENT_JSON_SAFETY_LIMITS
      )
    ).toBeUndefined()
  })

  it('enforces open type-pack count and total byte budgets', () => {
    expect(() =>
      assertOpenTypePackBudget(
        Array.from({ length: MAX_OPEN_TYPE_PACK_COUNT + 1 }, () => ({ size: 1 }))
      )
    ).toThrow(/Too many type packs/)

    expect(() =>
      assertOpenTypePackBudget([
        { size: MAX_TYPE_SYSTEM_FILE_BYTES + 1, name: 'big.typograph-types.json' },
      ])
    ).toThrow(/exceeds/)

    expect(() =>
      assertOpenTypePackBudget(
        Array.from(
          { length: Math.floor(MAX_OPEN_TYPE_PACKS_TOTAL_BYTES / MAX_TYPE_SYSTEM_FILE_BYTES) + 1 },
          () => ({
            size: MAX_TYPE_SYSTEM_FILE_BYTES,
          })
        )
      )
    ).toThrow(/in total/)

    expect(MAX_DOCUMENT_FILE_BYTES).toBe(32 * 1024 * 1024)
    expect(MAX_TYPE_SYSTEM_FILE_BYTES).toBe(1024 * 1024)
  })
})
