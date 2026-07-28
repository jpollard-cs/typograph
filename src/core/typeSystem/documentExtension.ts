import { z } from 'zod'

import { materializeTypeDefinitions, mergeTypeDefinitions } from './materialize'
import {
  resolveTypePacks,
  type TypePackCandidate,
  type TypePackRequirement,
  type TypeResolutionResult,
} from './resolver'
import {
  ExactVersionSchema,
  IntegritySchema,
  JsonValueSchema,
  PackIdSchema,
  TypeAppearanceStyleSchema,
  TypePackSchema,
  TypeSystemSchemaVersion,
  type TTypePack,
  type TTypePackDependency,
} from './schemas'

import type { TGraphDoc, TNodeTypeDefinition } from '../graphSchema'

export const TYPE_SYSTEM_EXTENSION_ID = '@typograph/type-system' as const
export const TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION = '1.1.0' as const

const NodeTypeOverrideSchema = z
  .object({
    label: z.string().min(1).max(256).optional(),
    icon: z.string().max(256).optional(),
    style: TypeAppearanceStyleSchema.optional(),
  })
  .strict()

export const TypeSystemOverlaySchema = z
  .object({
    disabledTypeIds: z.array(z.string().min(1).max(256)).max(4096).default([]),
    typeOverrides: z.record(z.string().min(1).max(256), NodeTypeOverrideSchema).default({}),
  })
  .default({ disabledTypeIds: [], typeOverrides: {} })

export const EmbeddedTypePackSchema = z
  .object({
    id: PackIdSchema,
    version: ExactVersionSchema,
    integrity: IntegritySchema,
    pack: TypePackSchema,
    modifiability: z.enum(['open', 'locked']).optional(),
    source: z
      .object({
        kind: z.enum(['file', 'hosted']),
        label: z.string().max(1024).optional(),
      })
      .optional(),
  })
  .strict()

/**
 * Document extension payload for `@typograph/type-system`.
 * Preserves CLI `bundled` / `dependencies` while adding immutable pack snapshots + overlay.
 */
export const TypeSystemExtensionSchema = z
  .object({
    schemaVersion: TypeSystemSchemaVersion.default(TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION),
    bundled: z.boolean().optional(),
    dependencies: z
      .array(
        z.object({
          id: PackIdSchema,
          version: ExactVersionSchema,
          integrity: IntegritySchema,
        })
      )
      .max(256)
      .optional(),
    packs: z.array(EmbeddedTypePackSchema).max(256).default([]),
    overlay: TypeSystemOverlaySchema,
  })
  .catchall(JsonValueSchema)
  .superRefine((extension, context) => {
    const seen = new Set<string>()
    extension.packs.forEach((entry, index) => {
      if (seen.has(entry.id)) {
        context.addIssue({
          code: 'custom',
          path: ['packs', index, 'id'],
          message: `Duplicate embedded pack '${entry.id}'`,
        })
      }
      seen.add(entry.id)
      if (entry.pack.id !== entry.id) {
        context.addIssue({
          code: 'custom',
          path: ['packs', index, 'pack', 'id'],
          message: `Embedded pack id '${entry.pack.id}' does not match lock id '${entry.id}'`,
        })
      }
      if (entry.pack.version !== entry.version) {
        context.addIssue({
          code: 'custom',
          path: ['packs', index, 'pack', 'version'],
          message: `Embedded pack version '${entry.pack.version}' does not match lock version '${entry.version}'`,
        })
      }
    })
  })

export type TTypeSystemOverlay = z.infer<typeof TypeSystemOverlaySchema>
export type TEmbeddedTypePack = z.infer<typeof EmbeddedTypePackSchema>
export type TTypeSystemExtension = z.infer<typeof TypeSystemExtensionSchema>
export type TNodeTypeOverride = z.infer<typeof NodeTypeOverrideSchema>

export function emptyTypeSystemOverlay(): TTypeSystemOverlay {
  return { disabledTypeIds: [], typeOverrides: {} }
}

export function emptyTypeSystemExtension(
  partial: Partial<TTypeSystemExtension> = {}
): TTypeSystemExtension {
  return TypeSystemExtensionSchema.parse({
    schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    packs: [],
    overlay: emptyTypeSystemOverlay(),
    ...partial,
  })
}

export function readTypeSystemExtension(
  extensions: TGraphDoc['extensions'] | undefined
): TTypeSystemExtension | undefined {
  const raw = extensions?.[TYPE_SYSTEM_EXTENSION_ID]
  if (raw === undefined) return undefined
  const parsed = TypeSystemExtensionSchema.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

export function writeTypeSystemExtension(
  extensions: TGraphDoc['extensions'] | undefined,
  extension: TTypeSystemExtension
): NonNullable<TGraphDoc['extensions']> {
  const { bundled, dependencies, ...rest } = extension
  const normalized = TypeSystemExtensionSchema.parse({
    ...rest,
    ...(bundled !== undefined ? { bundled } : {}),
    ...(dependencies !== undefined ? { dependencies } : {}),
  })
  return {
    ...(extensions ?? {}),
    [TYPE_SYSTEM_EXTENSION_ID]: normalized,
  }
}

export function packOwnsTypeId(packId: string, typeId: string): boolean {
  return typeId === packId || typeId.startsWith(`${packId}/`)
}

export function collectPackOwnedTypeIds(packs: readonly TEmbeddedTypePack[]): Set<string> {
  const owned = new Set<string>()
  for (const entry of packs) {
    for (const typeDef of entry.pack.types) {
      owned.add(`${entry.id}/${typeDef.id}`)
    }
  }
  return owned
}

function applyOverlayToDefinitions(
  definitions: readonly TNodeTypeDefinition[],
  overlay: TTypeSystemOverlay
): TNodeTypeDefinition[] {
  const disabled = new Set(overlay.disabledTypeIds)
  return definitions
    .filter((definition) => !disabled.has(definition.type))
    .map((definition) => {
      const override = overlay.typeOverrides[definition.type]
      if (!override) return definition
      return {
        ...definition,
        label: override.label ?? definition.label,
        icon: override.icon ?? definition.icon,
        style: override.style
          ? {
              ...definition.style,
              ...override.style,
            }
          : definition.style,
      }
    })
}

export function localCustomNodeTypes(
  nodeTypes: readonly TNodeTypeDefinition[] | undefined,
  packs: readonly TEmbeddedTypePack[]
): TNodeTypeDefinition[] {
  const owned = collectPackOwnedTypeIds(packs)
  return (nodeTypes ?? []).filter((definition) => !owned.has(definition.type))
}

export function resolveEmbeddedPacks(
  packs: readonly TEmbeddedTypePack[],
  requirements: readonly TypePackRequirement[]
): TypeResolutionResult {
  const candidates: TypePackCandidate[] = packs.map((entry) => ({
    pack: entry.pack,
    integrity: entry.integrity,
    source: entry.source?.label ?? `embedded:${entry.id}`,
    layer: 'document' as const,
  }))
  return resolveTypePacks(candidates, requirements)
}

/**
 * Derive effective `configuration.nodeTypes` from embedded packs + overlay + local customs.
 */
export function rematerializeEffectiveNodeTypes(doc: TGraphDoc): {
  nodeTypes: TNodeTypeDefinition[]
  extension: TTypeSystemExtension
  resolution: TypeResolutionResult
} {
  const extension =
    readTypeSystemExtension(doc.extensions) ??
    emptyTypeSystemExtension({
      dependencies: doc.typeDependencies as TTypePackDependency[] | undefined,
    })

  const requirements: TypePackRequirement[] =
    (doc.typeDependencies?.length ?? 0) > 0
      ? [...(doc.typeDependencies ?? [])]
      : extension.packs.map((entry) => ({
          id: entry.id,
          version: entry.version,
          integrity: entry.integrity,
        }))

  const resolution = resolveEmbeddedPacks(extension.packs, requirements)
  const materialized = materializeTypeDefinitions(resolution.types)
  const overlayed = applyOverlayToDefinitions(materialized, extension.overlay)
  const locals = localCustomNodeTypes(doc.configuration?.nodeTypes, extension.packs)
  const nodeTypes = mergeTypeDefinitions(overlayed, locals)

  return { nodeTypes, extension, resolution }
}

export function applyRematerializedNodeTypes(doc: TGraphDoc): TGraphDoc {
  const { nodeTypes, extension } = rematerializeEffectiveNodeTypes(doc)
  return {
    ...doc,
    extensions: writeTypeSystemExtension(doc.extensions, {
      ...extension,
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    }),
    configuration: {
      ...doc.configuration,
      nodeTypes,
    },
  }
}

/**
 * Seed overlay overrides from flattened FQ nodeTypes that differ from pack snapshots,
 * then rematerialize. Used for docs that hydrated packs into nodeTypes before MVP.
 */
export function reconcileTypeSystemExtension(doc: TGraphDoc): TGraphDoc {
  const existing = readTypeSystemExtension(doc.extensions)
  if (!existing || existing.packs.length === 0) {
    return existing ? applyRematerializedNodeTypes(doc) : doc
  }

  const resolution = resolveEmbeddedPacks(
    existing.packs,
    doc.typeDependencies ??
      existing.packs.map((entry) => ({
        id: entry.id,
        version: entry.version,
        integrity: entry.integrity,
      }))
  )
  const packBaseline = new Map(
    materializeTypeDefinitions(resolution.types).map((definition) => [definition.type, definition])
  )
  const overlay = {
    disabledTypeIds: [...existing.overlay.disabledTypeIds],
    typeOverrides: { ...existing.overlay.typeOverrides },
  }

  for (const nodeType of doc.configuration?.nodeTypes ?? []) {
    const baseline = packBaseline.get(nodeType.type)
    if (!baseline) continue
    if (overlay.typeOverrides[nodeType.type]) continue

    const override: TNodeTypeOverride = {}
    if (nodeType.label !== baseline.label) override.label = nodeType.label
    if ((nodeType.icon ?? undefined) !== (baseline.icon ?? undefined)) {
      override.icon = nodeType.icon
    }
    const styleDiff: NonNullable<TNodeTypeOverride['style']> = {}
    if (nodeType.style?.bgColor && nodeType.style.bgColor !== baseline.style?.bgColor) {
      styleDiff.bgColor = nodeType.style.bgColor
    }
    if (nodeType.style?.textColor && nodeType.style.textColor !== baseline.style?.textColor) {
      styleDiff.textColor = nodeType.style.textColor
    }
    if (nodeType.style?.borderColor && nodeType.style.borderColor !== baseline.style?.borderColor) {
      styleDiff.borderColor = nodeType.style.borderColor
    }
    if (nodeType.style?.shape && nodeType.style.shape !== baseline.style?.shape) {
      styleDiff.shape = nodeType.style.shape
    }
    if (Object.keys(styleDiff).length > 0) override.style = styleDiff

    if (Object.keys(override).length > 0) {
      overlay.typeOverrides[nodeType.type] = override
    }
  }

  return applyRematerializedNodeTypes({
    ...doc,
    extensions: writeTypeSystemExtension(doc.extensions, {
      ...existing,
      overlay,
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    }),
  })
}

export function upsertEmbeddedPack(
  extension: TTypeSystemExtension,
  entry: {
    pack: TTypePack
    integrity: string
    source?: TEmbeddedTypePack['source']
    modifiability?: TEmbeddedTypePack['modifiability']
  }
): TTypeSystemExtension {
  const nextPacks = extension.packs.filter((pack) => pack.id !== entry.pack.id)
  nextPacks.push({
    id: entry.pack.id,
    version: entry.pack.version,
    integrity: entry.integrity,
    pack: entry.pack,
    source: entry.source,
    modifiability: entry.modifiability,
  })
  nextPacks.sort((left, right) => left.id.localeCompare(right.id))
  return TypeSystemExtensionSchema.parse({
    ...extension,
    schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    packs: nextPacks,
  })
}

export function removeEmbeddedPack(doc: TGraphDoc, packId: string): TGraphDoc {
  const extension = readTypeSystemExtension(doc.extensions) ?? emptyTypeSystemExtension()
  const remainingPacks = extension.packs.filter((pack) => pack.id !== packId)
  const overlay: TTypeSystemOverlay = {
    disabledTypeIds: extension.overlay.disabledTypeIds.filter(
      (typeId) => !packOwnsTypeId(packId, typeId)
    ),
    typeOverrides: Object.fromEntries(
      Object.entries(extension.overlay.typeOverrides).filter(
        ([typeId]) => !packOwnsTypeId(packId, typeId)
      )
    ),
  }
  const typeDependencies = (doc.typeDependencies ?? []).filter((dep) => dep.id !== packId)

  return applyRematerializedNodeTypes({
    ...doc,
    typeDependencies: typeDependencies.length > 0 ? typeDependencies : undefined,
    extensions: writeTypeSystemExtension(doc.extensions, {
      ...extension,
      packs: remainingPacks,
      overlay,
      ...(extension.dependencies
        ? {
            dependencies: extension.dependencies.filter((dep) => dep.id !== packId),
          }
        : {}),
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    }),
  })
}

export function setTypeDisabled(doc: TGraphDoc, typeId: string, disabled: boolean): TGraphDoc {
  const extension = readTypeSystemExtension(doc.extensions) ?? emptyTypeSystemExtension()
  const disabledTypeIds = new Set(extension.overlay.disabledTypeIds)
  if (disabled) disabledTypeIds.add(typeId)
  else disabledTypeIds.delete(typeId)

  return applyRematerializedNodeTypes({
    ...doc,
    extensions: writeTypeSystemExtension(doc.extensions, {
      ...extension,
      overlay: {
        ...extension.overlay,
        disabledTypeIds: [...disabledTypeIds].sort(),
      },
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    }),
  })
}

export function setTypeAppearanceOverride(
  doc: TGraphDoc,
  typeId: string,
  override: TNodeTypeOverride | null
): TGraphDoc {
  const extension = readTypeSystemExtension(doc.extensions) ?? emptyTypeSystemExtension()
  const typeOverrides = { ...extension.overlay.typeOverrides }
  if (override === null || Object.keys(override).length === 0) {
    delete typeOverrides[typeId]
  } else {
    typeOverrides[typeId] = NodeTypeOverrideSchema.parse(override)
  }

  return applyRematerializedNodeTypes({
    ...doc,
    extensions: writeTypeSystemExtension(doc.extensions, {
      ...extension,
      overlay: {
        ...extension.overlay,
        typeOverrides,
      },
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    }),
  })
}

export function exportOverlayJson(
  doc: TGraphDoc,
  packId?: string
): {
  kind: 'typograph.type-system-overlay'
  schemaVersion: string
  packId?: string
  overlay: TTypeSystemOverlay
} {
  const extension = readTypeSystemExtension(doc.extensions) ?? emptyTypeSystemExtension()
  if (!packId) {
    return {
      kind: 'typograph.type-system-overlay',
      schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
      overlay: extension.overlay,
    }
  }

  return {
    kind: 'typograph.type-system-overlay',
    schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
    packId,
    overlay: {
      disabledTypeIds: extension.overlay.disabledTypeIds.filter((typeId) =>
        packOwnsTypeId(packId, typeId)
      ),
      typeOverrides: Object.fromEntries(
        Object.entries(extension.overlay.typeOverrides).filter(([typeId]) =>
          packOwnsTypeId(packId, typeId)
        )
      ),
    },
  }
}
