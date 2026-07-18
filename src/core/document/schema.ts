import { z } from 'zod'

import { GraphConfigurationSchema, GraphState, ThemeEnum } from '../graphSchema'
import {
  ExactVersionSchema,
  JsonObjectSchema,
  JsonValueSchema,
  TypePackDependenciesSchema,
} from '../typeSystem/schemas'

export const TYPOGRAPH_DOCUMENT_KIND = 'typograph.document' as const
export const CURRENT_DOCUMENT_SCHEMA_VERSION = '2.0.0' as const

export const DocumentSchemaVersion = ExactVersionSchema.regex(
  /^2\./,
  'Unsupported document schema major version'
)

export const ExtensionIdSchema = z
  .string()
  .max(128)
  .refine(
    (value) =>
      /^@[a-z0-9](?:[a-z0-9._-]{0,62})\/[a-z0-9](?:[a-z0-9._-]{0,62})$/.test(value) ||
      /^[a-z0-9](?:[a-z0-9-]{0,62}\.)+[a-z0-9](?:[a-z0-9-]{0,62})$/.test(value),
    'Expected a scoped package ID or reverse-domain extension ID'
  )

export const DocumentExtensionsSchema = z.record(ExtensionIdSchema, JsonValueSchema)

function preservingDataOnlyUnknown<T extends z.ZodObject>(schema: T): T {
  return schema.catchall(JsonValueSchema) as unknown as T
}

/**
 * Canonical, source-controlled Typograph document. Unknown fields are retained
 * within the supported schema major so additive minor versions round-trip.
 */
export const TypographDocumentSchema = preservingDataOnlyUnknown(
  z.object({
    kind: z.literal(TYPOGRAPH_DOCUMENT_KIND),
    schemaVersion: DocumentSchemaVersion,
    createdWith: ExactVersionSchema,
    minimumRuntimeVersion: ExactVersionSchema.optional(),
    title: z.string().max(4096).optional(),
    theme: ThemeEnum.optional(),
    snapshot: GraphState,
    configuration: GraphConfigurationSchema,
    typeDependencies: TypePackDependenciesSchema.optional(),
    templates: z.record(z.string(), GraphState).optional(),
    metadata: JsonObjectSchema.optional(),
    extensions: DocumentExtensionsSchema,
  })
)

export type TTypographDocument = z.infer<typeof TypographDocumentSchema>
