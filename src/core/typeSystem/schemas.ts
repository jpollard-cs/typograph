import { z } from 'zod'

export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(JsonValueSchema),
    z.record(z.string(), JsonValueSchema),
  ])
)

export const JsonObjectSchema = z.record(z.string(), JsonValueSchema)

const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/
const PACK_ID_PATTERN = /^@[a-z0-9](?:[a-z0-9._-]{0,62})\/[a-z0-9](?:[a-z0-9._-]{0,62})$/
const LOCAL_ID_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{0,126}[a-z0-9])?$/
const TRAIT_ID_PATTERN = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/
const PLUGIN_ID_PATTERN = /^(?:@[a-z0-9](?:[a-z0-9._-]{0,62})\/)?[a-z0-9](?:[a-z0-9._-]{0,62})$/
const SHA256_INTEGRITY_PATTERN = /^sha256-[A-Za-z0-9+/]{43}=$/
const EXECUTABLE_FIELD_NAMES = new Set([
  'code',
  'entrypoint',
  'hooks',
  'install',
  'installhook',
  'lifecycle',
  'module',
  'moduleurl',
  'remoteicon',
  'renderer',
  'rendererurl',
  'script',
  'scripts',
])

function rejectExecutableFields(value: object, context: z.RefinementCtx): void {
  Object.keys(value).forEach((key) => {
    const normalized = key.toLowerCase().replace(/[^a-z]/g, '')
    if (EXECUTABLE_FIELD_NAMES.has(normalized)) {
      context.addIssue({
        code: 'custom',
        path: [key],
        message: `Executable field '${key}' is forbidden in data-only artifacts`,
      })
    }
  })
}

export const ExactVersionSchema = z
  .string()
  .max(128)
  .regex(SEMVER_PATTERN, 'Expected an exact semantic version')

export const TypeSystemSchemaVersion = ExactVersionSchema.refine(
  (version) => version.split('.', 1)[0] === '1',
  'Unsupported type-system schema major version'
)

export const PackIdSchema = z
  .string()
  .max(128)
  .regex(PACK_ID_PATTERN, 'Expected a lowercase scoped ID such as @acme/platform')

export const ProfileIdSchema = PackIdSchema

export const LocalTypeIdSchema = z
  .string()
  .max(128)
  .regex(LOCAL_ID_PATTERN, 'Expected a lowercase local type ID')

export const TraitIdSchema = z
  .string()
  .max(128)
  .regex(TRAIT_ID_PATTERN, 'Expected a lowercase trait ID')

export const PluginIdSchema = z
  .string()
  .max(128)
  .regex(PLUGIN_ID_PATTERN, 'Expected a package-style plugin ID')

export const IntegritySchema = z
  .string()
  .regex(SHA256_INTEGRITY_PATTERN, 'Expected a SHA-256 SRI digest')

const NodeShapeSchema = z.enum(['rounded', 'sharp', 'pill', 'card', 'minimal'])

export const TypeAppearanceStyleSchema = z
  .object({
    bgColor: z.string().max(128).optional(),
    textColor: z.string().max(128).optional(),
    borderColor: z.string().max(128).optional(),
    shape: NodeShapeSchema.optional(),
  })
  .catchall(JsonValueSchema)

export const TypeAppearanceSchema = z
  .object({
    icon: z.string().max(256).optional(),
    style: TypeAppearanceStyleSchema.optional(),
    themeStyles: z.record(z.string().max(64), TypeAppearanceStyleSchema).optional(),
  })
  .catchall(JsonValueSchema)
  .superRefine(rejectExecutableFields)

function rejectExternalSchemaReferences(
  value: { [key: string]: JsonValue },
  context: z.RefinementCtx
): void {
  const pending: Array<{ value: JsonValue; path: Array<string | number> }> = [{ value, path: [] }]

  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break

    if (Array.isArray(current.value)) {
      current.value.forEach((item, index) => {
        pending.push({ value: item, path: [...current.path, index] })
      })
      continue
    }

    if (current.value === null || typeof current.value !== 'object') continue

    Object.entries(current.value).forEach(([key, item]) => {
      const path = [...current.path, key]
      if (
        (key === '$ref' || key === '$dynamicRef') &&
        typeof item === 'string' &&
        !item.startsWith('#')
      ) {
        context.addIssue({
          code: 'custom',
          path,
          message: 'External JSON Schema references are not supported',
        })
      }
      pending.push({ value: item, path })
    })
  }
}

export const TypePropertiesSchema = JsonObjectSchema.superRefine(rejectExternalSchemaReferences)

export const TypePackTypeSchema = z
  .object({
    id: LocalTypeIdSchema,
    label: z.string().min(1).max(256),
    description: z.string().max(4096).optional(),
    traits: z.array(TraitIdSchema).max(64).optional(),
    propertiesSchema: TypePropertiesSchema.optional(),
    appearance: TypeAppearanceSchema.optional(),
  })
  .catchall(JsonValueSchema)
  .superRefine((definition, context) => {
    rejectExecutableFields(definition, context)
    const seen = new Set<string>()
    definition.traits?.forEach((trait, index) => {
      if (seen.has(trait)) {
        context.addIssue({
          code: 'custom',
          path: ['traits', index],
          message: `Duplicate trait '${trait}'`,
        })
      }
      seen.add(trait)
    })
  })

export const TypePackSchema = z
  .object({
    kind: z.literal('typograph.type-pack'),
    schemaVersion: TypeSystemSchemaVersion,
    id: PackIdSchema,
    version: ExactVersionSchema,
    description: z.string().max(4096).optional(),
    types: z.array(TypePackTypeSchema).max(1024),
  })
  .catchall(JsonValueSchema)
  .superRefine((pack, context) => {
    rejectExecutableFields(pack, context)
    const seen = new Set<string>()
    pack.types.forEach((definition, index) => {
      if (seen.has(definition.id)) {
        context.addIssue({
          code: 'custom',
          path: ['types', index, 'id'],
          message: `Duplicate type ID '${definition.id}'`,
        })
      }
      seen.add(definition.id)
    })
  })

export const ProfileSchema = z
  .object({
    kind: z.literal('typograph.profile'),
    schemaVersion: TypeSystemSchemaVersion,
    id: ProfileIdSchema,
    version: ExactVersionSchema,
    description: z.string().max(4096).optional(),
    typePacks: z.array(PackIdSchema).max(256),
    defaults: JsonObjectSchema.optional(),
    suggestedPlugins: z.array(PluginIdSchema).max(256).optional(),
  })
  .catchall(JsonValueSchema)
  .superRefine(rejectExecutableFields)
  .superRefine((profile, context) => {
    const packIds = new Set<string>()
    profile.typePacks.forEach((id, index) => {
      if (packIds.has(id)) {
        context.addIssue({
          code: 'custom',
          path: ['typePacks', index],
          message: `Duplicate type-pack ID '${id}'`,
        })
      }
      packIds.add(id)
    })
  })

function isSafeRelativeArtifactPath(value: string, suffix: string): boolean {
  if (!value.startsWith('./') || !value.endsWith(suffix) || value.includes('\\')) return false
  if (value.includes('\0') || value.includes('://')) return false

  const segments = value.slice(2).split('/')
  return (
    segments.length > 0 &&
    segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..')
  )
}

export const TypePackFileSchema = z
  .string()
  .max(1024)
  .refine(
    (value) => isSafeRelativeArtifactPath(value, '.typograph-types.json'),
    'Expected a project-relative .typograph-types.json path'
  )

export const ProfileFileSchema = z
  .string()
  .max(1024)
  .refine(
    (value) => isSafeRelativeArtifactPath(value, '.typograph-profile.json'),
    'Expected a project-relative .typograph-profile.json path'
  )

export const TypePackSpecifierSchema = z.union([PackIdSchema, TypePackFileSchema])
export const ProfileSpecifierSchema = z.union([ProfileIdSchema, ProfileFileSchema])

export const ProjectConfigSchema = z
  .object({
    kind: z.literal('typograph.config'),
    schemaVersion: TypeSystemSchemaVersion,
    typePacks: z.array(TypePackSpecifierSchema).max(256).optional(),
    profiles: z.array(ProfileSpecifierSchema).max(256).optional(),
    defaultProfile: ProfileIdSchema.optional(),
  })
  .catchall(JsonValueSchema)

export const UserConfigSchema = z
  .object({
    kind: z.literal('typograph.user-config'),
    schemaVersion: TypeSystemSchemaVersion,
    defaultProfile: ProfileIdSchema.optional(),
  })
  .catchall(JsonValueSchema)

export const LockSourceSchema = z
  .string()
  .max(1024)
  .refine(
    (value) => value.startsWith('./') || value.startsWith('builtin:') || value.startsWith('user:'),
    'Lock sources must be project-relative, built-in, or explicitly user-installed'
  )
  .refine(
    (value) =>
      !value.startsWith('./') ||
      isSafeRelativeArtifactPath(value, '.typograph-types.json') ||
      isSafeRelativeArtifactPath(value, '.typograph-profile.json'),
    'Project lock sources must be canonical artifact paths contained by the project'
  )
  .refine(
    (value) => !value.includes('\0') && !value.includes('://'),
    'URL lock sources are forbidden'
  )

export const LockedTypePackSchema = z.object({
  id: PackIdSchema,
  version: ExactVersionSchema,
  integrity: IntegritySchema,
  source: LockSourceSchema,
})

export const LockedProfileSchema = z.object({
  id: ProfileIdSchema,
  version: ExactVersionSchema,
  integrity: IntegritySchema,
  source: LockSourceSchema,
})

function addDuplicateIdIssues(
  entries: ReadonlyArray<{ id: string }>,
  path: string,
  context: z.RefinementCtx
): void {
  const seen = new Set<string>()
  entries.forEach((entry, index) => {
    if (seen.has(entry.id)) {
      context.addIssue({
        code: 'custom',
        path: [path, index, 'id'],
        message: `Duplicate artifact ID '${entry.id}'`,
      })
    }
    seen.add(entry.id)
  })
}

export const LockfileSchema = z
  .object({
    kind: z.literal('typograph.lock'),
    schemaVersion: TypeSystemSchemaVersion,
    typePacks: z.array(LockedTypePackSchema).max(256).optional(),
    profiles: z.array(LockedProfileSchema).max(256).optional(),
  })
  .catchall(JsonValueSchema)
  .superRefine((lockfile, context) => {
    addDuplicateIdIssues(lockfile.typePacks ?? [], 'typePacks', context)
    addDuplicateIdIssues(lockfile.profiles ?? [], 'profiles', context)
  })

export const TypePackDependencySchema = z.object({
  id: PackIdSchema,
  version: ExactVersionSchema,
  integrity: IntegritySchema,
})

export const TypePackDependenciesSchema = z
  .array(TypePackDependencySchema)
  .max(256)
  .superRefine((dependencies, context) => {
    const seen = new Set<string>()
    dependencies.forEach((dependency, index) => {
      if (seen.has(dependency.id)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: `Duplicate type-pack dependency '${dependency.id}'`,
        })
      }
      seen.add(dependency.id)
    })
  })

export type TTypePack = z.infer<typeof TypePackSchema>
export type TTypePackType = z.infer<typeof TypePackTypeSchema>
export type TProfile = z.infer<typeof ProfileSchema>
export type TProjectConfig = z.infer<typeof ProjectConfigSchema>
export type TUserConfig = z.infer<typeof UserConfigSchema>
export type TLockfile = z.infer<typeof LockfileSchema>
export type TTypePackDependency = z.infer<typeof TypePackDependencySchema>
