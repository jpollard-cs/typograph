import { parseDocumentInput } from './parseDocumentInput'
import { diffCanonicalDocuments } from '../domain/diffCanonicalDocuments'

import type { DocumentMergePolicy } from '../domain/collectionPolicies'
import type { DiffDocumentResult } from '../domain/types'

export interface DiffTypographDocumentsRequest {
  readonly after: unknown
  readonly before: unknown
  readonly policy: DocumentMergePolicy
}

export function diffTypographDocuments({
  after,
  before,
  policy,
}: DiffTypographDocumentsRequest): DiffDocumentResult {
  const parsedBefore = parseDocumentInput({ input: 'before', value: before })
  const parsedAfter = parseDocumentInput({ input: 'after', value: after })
  if (!parsedBefore.ok || !parsedAfter.ok) {
    const errors = [
      ...(parsedBefore.ok ? [] : [parsedBefore.error]),
      ...(parsedAfter.ok ? [] : [parsedAfter.error]),
    ]
    return { errors, status: 'rejected' }
  }

  const changes = diffCanonicalDocuments({
    after: parsedAfter.document,
    before: parsedBefore.document,
    policy,
  })
  return changes.length === 0
    ? { changes: [], status: 'identical' }
    : { changes, status: 'different' }
}
