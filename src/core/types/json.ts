import { z } from 'zod'

/**
 * Type-safe JSON value types for serialization boundaries
 */
export type JsonPrimitive = string | number | boolean | null
export type JsonArray = JsonValue[]
export type JsonObject = { [key: string]: JsonValue | undefined }
export type JsonValue = JsonPrimitive | JsonArray | JsonObject

/**
 * Validates and sanitizes a value for JSON serialization.
 * Strips non-serializable values (functions, symbols, undefined).
 * Throws if the value contains circular references.
 */
export function sanitizeForJson<T extends JsonValue>(value: unknown): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T
  } catch (e) {
    throw new Error(`Value is not JSON-serializable: ${(e as Error).message}`)
  }
}

/**
 * Type guard to check if a value is JSON-serializable
 *
 * Note: This function performs a shallow check for common non-serializable types.
 * Objects with toJSON() methods (like Date) are considered serializable since
 * JSON.stringify() will call toJSON() during serialization.
 */
export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null) return true
  const type = typeof value
  if (type === 'string' || type === 'number' || type === 'boolean') return true
  if (type === 'function' || type === 'symbol' || type === 'undefined') return false
  if (Array.isArray(value)) return value.every(isJsonValue)
  if (type === 'object') {
    // Objects with toJSON (like Date) are serializable
    if (typeof (value as Record<string, unknown>).toJSON === 'function') return true
    return Object.values(value as object)
      .filter((v) => v !== undefined) // undefined values are omitted in JSON, so they are valid key checks
      .every(isJsonValue)
  }
  return false
}

/**
 * Zod schema for JSON values - use at API/storage boundaries
 */
const jsonPrimitive = z.union([z.string(), z.number(), z.boolean(), z.null()])

export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    jsonPrimitive,
    z.array(JsonValueSchema),
    z.record(z.string(), z.union([JsonValueSchema, z.undefined()])),
  ])
)

/**
 * Helper for schemas that allow JSON values or undefined (e.g., optional properties)
 * Use with .catchall() to allow extra fields while maintaining type safety
 */
export const JsonValueOrUndefined = z.union([JsonValueSchema, z.undefined()])

export const JsonObjectSchema: z.ZodType<JsonObject> = z.record(z.string(), JsonValueOrUndefined)
