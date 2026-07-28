/**
 * Browser-safe JSON complexity / prototype-pollution checks.
 * Shared by document and type-system parse pipelines (CLI + website).
 */

export const FORBIDDEN_JSON_OBJECT_KEYS = ['__proto__', 'prototype', 'constructor'] as const

/** ADR / CLI document read bound (32 MiB). */
export const MAX_DOCUMENT_FILE_BYTES = 32 * 1024 * 1024
export const MAX_DOCUMENT_JSON_DEPTH = 128
export const MAX_DOCUMENT_JSON_VALUES = 1_000_000

/** ADR type-system artifact bounds (1 MiB, depth 64, 100k values). */
export const MAX_TYPE_SYSTEM_FILE_BYTES = 1024 * 1024
export const MAX_TYPE_SYSTEM_JSON_DEPTH = 64
export const MAX_TYPE_SYSTEM_JSON_VALUES = 100_000

/** Multi-select / folder open pack budget (P1). */
export const MAX_OPEN_TYPE_PACK_COUNT = 256
export const MAX_OPEN_TYPE_PACKS_TOTAL_BYTES = 32 * 1024 * 1024

/** Plugin / non-JSON FileReader imports. */
export const MAX_PLUGIN_IMPORT_FILE_BYTES = MAX_DOCUMENT_FILE_BYTES

export interface JsonSafetyLimits {
  readonly maxDepth: number
  readonly maxValues: number
}

export const DOCUMENT_JSON_SAFETY_LIMITS: JsonSafetyLimits = {
  maxDepth: MAX_DOCUMENT_JSON_DEPTH,
  maxValues: MAX_DOCUMENT_JSON_VALUES,
}

export const TYPE_SYSTEM_JSON_SAFETY_LIMITS: JsonSafetyLimits = {
  maxDepth: MAX_TYPE_SYSTEM_JSON_DEPTH,
  maxValues: MAX_TYPE_SYSTEM_JSON_VALUES,
}

export type JsonSafetyViolationCode = 'too-many-values' | 'max-depth' | 'forbidden-key'

export interface JsonSafetyViolation {
  readonly code: JsonSafetyViolationCode
  readonly message: string
  readonly key?: string
}

const FORBIDDEN_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_JSON_OBJECT_KEYS)

export function isForbiddenJsonObjectKey(key: string): boolean {
  return FORBIDDEN_KEY_SET.has(key)
}

export function findJsonSafetyViolation(
  value: unknown,
  limits: JsonSafetyLimits
): JsonSafetyViolation | undefined {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }]
  let values = 0

  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break

    values += 1
    if (values > limits.maxValues) {
      return {
        code: 'too-many-values',
        message: `contains more than ${limits.maxValues} JSON values`,
      }
    }
    if (current.depth > limits.maxDepth) {
      return {
        code: 'max-depth',
        message: `exceeds the maximum JSON nesting depth of ${limits.maxDepth}`,
      }
    }

    if (Array.isArray(current.value)) {
      for (const item of current.value) {
        pending.push({ value: item, depth: current.depth + 1 })
      }
      continue
    }

    if (current.value === null || typeof current.value !== 'object') continue

    for (const [key, item] of Object.entries(current.value)) {
      if (isForbiddenJsonObjectKey(key)) {
        return {
          code: 'forbidden-key',
          message: `contains the forbidden object key '${key}'`,
          key,
        }
      }
      pending.push({ value: item, depth: current.depth + 1 })
    }
  }

  return undefined
}

export class JsonSafetyError extends Error {
  readonly code: JsonSafetyViolationCode
  readonly label: string
  readonly key?: string

  constructor(code: JsonSafetyViolationCode, label: string, message: string, key?: string) {
    super(message)
    this.name = 'JsonSafetyError'
    this.code = code
    this.label = label
    this.key = key
  }
}

export function assertJsonSafety(value: unknown, limits: JsonSafetyLimits, label: string): void {
  const violation = findJsonSafetyViolation(value, limits)
  if (!violation) return
  throw new JsonSafetyError(violation.code, label, `${label} ${violation.message}`, violation.key)
}

export function assertByteLengthWithinLimit(
  byteLength: number,
  maxBytes: number,
  label: string
): void {
  if (byteLength > maxBytes) {
    throw new Error(`${label} exceeds ${maxBytes} bytes`)
  }
}

export function assertOpenTypePackBudget(
  packs: ReadonlyArray<{ size: number; name?: string }>
): void {
  if (packs.length > MAX_OPEN_TYPE_PACK_COUNT) {
    throw new Error(
      `Too many type packs selected (${packs.length}); maximum is ${MAX_OPEN_TYPE_PACK_COUNT}`
    )
  }

  let total = 0
  for (const pack of packs) {
    if (pack.size > MAX_TYPE_SYSTEM_FILE_BYTES) {
      const name = pack.name ? `'${pack.name}'` : 'Type pack'
      throw new Error(`${name} exceeds ${MAX_TYPE_SYSTEM_FILE_BYTES} bytes`)
    }
    total += pack.size
    if (total > MAX_OPEN_TYPE_PACKS_TOTAL_BYTES) {
      throw new Error(
        `Selected type packs exceed ${MAX_OPEN_TYPE_PACKS_TOTAL_BYTES} bytes in total`
      )
    }
  }
}
