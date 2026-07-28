import { TypePackSchema, type TTypePack } from './schemas'
import {
  JsonSafetyError,
  MAX_TYPE_SYSTEM_FILE_BYTES,
  TYPE_SYSTEM_JSON_SAFETY_LIMITS,
  assertJsonSafety,
} from '../json/jsonSafety'

import type { ZodType } from 'zod'

export type TypeSystemParseErrorCode =
  'file-too-large' | 'invalid-json' | 'artifact-limit' | 'invalid-artifact'

export class TypeSystemParseError extends Error {
  readonly code: TypeSystemParseErrorCode
  readonly label: string

  constructor(code: TypeSystemParseErrorCode, label: string, message: string) {
    super(message)
    this.name = 'TypeSystemParseError'
    this.code = code
    this.label = label
  }
}

export interface ParsedTypeSystemJson {
  text: string
  value: unknown
}

export interface ParsedTypeSystemArtifact<T> extends ParsedTypeSystemJson {
  artifact: T
}

function formatSchemaIssues(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>
): string {
  return issues
    .slice(0, 5)
    .map((issue) => {
      const location = issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''
      return `${location}${issue.message}`
    })
    .join('; ')
}

function mapJsonSafetyToTypeSystemError(
  error: JsonSafetyError,
  label: string
): TypeSystemParseError {
  if (error.code === 'forbidden-key') {
    return new TypeSystemParseError('invalid-artifact', label, error.message)
  }
  return new TypeSystemParseError('artifact-limit', label, error.message)
}

/**
 * Decode UTF-8 (fatal) → JSON.parse → type-system safety limits.
 * Enforces {@link MAX_TYPE_SYSTEM_FILE_BYTES}. Schema validation is optional.
 */
export function parseTypeSystemArtifactBytes(
  bytes: Uint8Array,
  label = '<type-system-artifact>'
): ParsedTypeSystemJson {
  if (bytes.byteLength > MAX_TYPE_SYSTEM_FILE_BYTES) {
    throw new TypeSystemParseError(
      'file-too-large',
      label,
      `Type-system artifact '${label}' exceeds ${MAX_TYPE_SYSTEM_FILE_BYTES} bytes`
    )
  }

  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new TypeSystemParseError(
      'invalid-json',
      label,
      `Type-system artifact '${label}' is not valid UTF-8`
    )
  }

  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch (error) {
    throw new TypeSystemParseError(
      'invalid-json',
      label,
      `Type-system artifact '${label}' is not valid JSON: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  }

  try {
    assertJsonSafety(value, TYPE_SYSTEM_JSON_SAFETY_LIMITS, label)
  } catch (error) {
    if (error instanceof JsonSafetyError) {
      throw mapJsonSafetyToTypeSystemError(error, label)
    }
    throw error
  }

  return { text, value }
}

export function parseTypedTypeSystemArtifactBytes<T>(
  bytes: Uint8Array,
  label: string,
  schema: ZodType<T>
): ParsedTypeSystemArtifact<T> {
  const parsed = parseTypeSystemArtifactBytes(bytes, label)
  const result = schema.safeParse(parsed.value)
  if (!result.success) {
    throw new TypeSystemParseError(
      'invalid-artifact',
      label,
      `Invalid type-system artifact '${label}': ${formatSchemaIssues(result.error.issues)}`
    )
  }
  return { ...parsed, artifact: result.data }
}

/** Parse bytes as a type pack with {@link TypePackSchema}. Integrity stays caller-side. */
export function parseTypePackArtifactBytes(
  bytes: Uint8Array,
  label = '<type-pack>'
): ParsedTypeSystemArtifact<TTypePack> {
  return parseTypedTypeSystemArtifactBytes(bytes, label, TypePackSchema)
}
