import { z } from 'zod'

import { TypographDocumentSchema } from './schema'

export function createDocumentJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(TypographDocumentSchema, {
    target: 'draft-2020-12',
    unrepresentable: 'any',
  })
  return {
    ...schema,
    $id: 'https://typograph.dev/schema/typograph-document.json',
    title: 'Typograph Document',
  }
}
