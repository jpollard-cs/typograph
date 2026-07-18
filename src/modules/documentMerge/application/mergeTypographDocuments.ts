import { parseDocumentInput } from './parseDocumentInput'
import { mergeCanonicalDocuments } from '../domain/mergeCanonicalDocuments'

import type { DocumentMergePolicy } from '../domain/collectionPolicies'
import type { MergeDocumentResult } from '../domain/types'

export interface MergeTypographDocumentsRequest {
  readonly base: unknown
  readonly ours: unknown
  readonly policy: DocumentMergePolicy
  readonly theirs: unknown
}

export function mergeTypographDocuments({
  base,
  ours,
  policy,
  theirs,
}: MergeTypographDocumentsRequest): MergeDocumentResult {
  const parsedBase = parseDocumentInput({ input: 'base', value: base })
  const parsedOurs = parseDocumentInput({ input: 'ours', value: ours })
  const parsedTheirs = parseDocumentInput({ input: 'theirs', value: theirs })
  if (!parsedBase.ok || !parsedOurs.ok || !parsedTheirs.ok) {
    const errors = [
      ...(parsedBase.ok ? [] : [parsedBase.error]),
      ...(parsedOurs.ok ? [] : [parsedOurs.error]),
      ...(parsedTheirs.ok ? [] : [parsedTheirs.error]),
    ]
    return { errors, status: 'rejected' }
  }

  return mergeCanonicalDocuments({
    base: parsedBase.document,
    ours: parsedOurs.document,
    policy,
    theirs: parsedTheirs.document,
  })
}
