import {
  DOCUMENT_JSON_SAFETY_LIMITS,
  JsonSafetyError,
  MAX_DOCUMENT_FILE_BYTES,
  assertJsonSafety,
} from '../json/jsonSafety'

export type DocumentParseErrorCode = 'file-too-large' | 'invalid-json' | 'unsafe-json'

export class DocumentParseError extends Error {
  readonly code: DocumentParseErrorCode
  readonly label: string

  constructor(code: DocumentParseErrorCode, label: string, message: string) {
    super(message)
    this.name = 'DocumentParseError'
    this.code = code
    this.label = label
  }
}

export interface ParsedDocumentJson {
  text: string
  value: unknown
}

function mapJsonSafetyToDocumentError(error: JsonSafetyError, label: string): DocumentParseError {
  return new DocumentParseError('unsafe-json', label, error.message)
}

/**
 * Decode UTF-8 (fatal) → JSON.parse → document-oriented safety checks.
 * Enforces {@link MAX_DOCUMENT_FILE_BYTES} on the byte length.
 */
export function parseDocumentJsonBytes(
  bytes: Uint8Array,
  label = '<document>'
): ParsedDocumentJson {
  if (bytes.byteLength > MAX_DOCUMENT_FILE_BYTES) {
    throw new DocumentParseError(
      'file-too-large',
      label,
      `Document '${label}' exceeds ${MAX_DOCUMENT_FILE_BYTES} bytes`
    )
  }

  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new DocumentParseError('invalid-json', label, `Document '${label}' is not valid UTF-8`)
  }

  let value: unknown
  try {
    value = JSON.parse(text) as unknown
  } catch (error) {
    throw new DocumentParseError(
      'invalid-json',
      label,
      `Document '${label}' is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  try {
    assertJsonSafety(value, DOCUMENT_JSON_SAFETY_LIMITS, label)
  } catch (error) {
    if (error instanceof JsonSafetyError) {
      throw mapJsonSafetyToDocumentError(error, label)
    }
    throw error
  }

  return { text, value }
}
