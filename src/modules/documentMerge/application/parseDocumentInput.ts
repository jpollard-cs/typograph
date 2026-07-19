import { validateJsonInput } from './jsonInputSafety'
import { TypographDocumentSchema, type TTypographDocument } from '../../../core/document'
import { validateDocumentIntegrity } from '../domain/documentIntegrity'
import { formatDocumentPath } from '../domain/path'

import type { DocumentInputError, DocumentInputName } from '../domain/types'

export type ParseDocumentInputResult =
  | { readonly document: TTypographDocument; readonly ok: true }
  | { readonly error: DocumentInputError; readonly ok: false }

export function parseDocumentInput({
  input,
  value,
}: {
  readonly input: DocumentInputName
  readonly value: unknown
}): ParseDocumentInputResult {
  const jsonIssues = validateJsonInput(value)
  if (jsonIssues.length > 0) {
    return {
      error: {
        code: 'invalid-document',
        input,
        issues: jsonIssues,
        message: `${input} contains values that are not safe JSON data`,
      },
      ok: false,
    }
  }

  const parsed = TypographDocumentSchema.safeParse(value)
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 32).map((issue) => ({
      message: issue.message,
      path: formatDocumentPath(issue.path.map(String)),
    }))
    return {
      error: {
        code: 'invalid-document',
        input,
        issues,
        message: `${input} is not a supported canonical Typograph document`,
      },
      ok: false,
    }
  }

  const violations = validateDocumentIntegrity(parsed.data)
  if (violations.length > 0) {
    return {
      error: {
        code: 'invalid-aggregate',
        input,
        issues: violations.map(({ message, path }) => ({ message, path })),
        message: `${input} violates ${violations.length} document invariant${violations.length === 1 ? '' : 's'}`,
      },
      ok: false,
    }
  }

  return { document: parsed.data, ok: true }
}
