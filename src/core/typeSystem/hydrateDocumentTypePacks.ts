import {
  emptyTypeSystemExtension,
  readTypeSystemExtension,
  reconcileTypeSystemExtension,
  upsertEmbeddedPack,
  writeTypeSystemExtension,
  TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
} from './documentExtension'
import { sha256IntegrityBytes } from './integrity'
import { parseTypeSystemArtifactBytes } from './parseTypePackArtifact'
import {
  resolveTypePacks,
  type TypePackCandidate,
  type TypePackRequirement,
  type TypeResolutionResult,
} from './resolver'
import { TypePackSchema, type TTypePack } from './schemas'

import type { TGraphDoc } from '../graphSchema'

export interface TypePackFilePayload {
  /** Human-readable source label (file name or relative path). */
  source: string
  /** Raw file bytes used for integrity digests. */
  bytes: Uint8Array
  /** Optional pre-parsed JSON; otherwise `bytes` are decoded as UTF-8 JSON. */
  json?: unknown
}

export interface HydrateGraphDocTypePacksOptions {
  /**
   * When true (Manage Types import), each valid pack also becomes a requirement
   * so types apply even if the document did not yet list that dependency.
   */
  synthesizeRequirementsFromPacks?: boolean
}

export interface HydrateGraphDocTypePacksResult {
  doc: TGraphDoc
  resolution: TypeResolutionResult
}

function decodeJson(bytes: Uint8Array, source: string): unknown {
  return parseTypeSystemArtifactBytes(bytes, source).value
}

function upsertTypeDependencies(
  existing: TGraphDoc['typeDependencies'],
  packs: readonly { pack: TTypePack; integrity: string }[]
): TGraphDoc['typeDependencies'] {
  const byId = new Map((existing ?? []).map((entry) => [entry.id, entry]))
  for (const { pack, integrity } of packs) {
    byId.set(pack.id, { id: pack.id, version: pack.version, integrity })
  }
  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id))
}

/**
 * Resolve selected type-pack files against a runtime graph document, embed
 * immutable pack snapshots in `extensions['@typograph/type-system']`, and
 * rematerialize effective `configuration.nodeTypes`.
 *
 * Soft-fails pack *resolution* so a diagram can still open when companions are
 * missing, mismatched, or unreadable (unknown types keep generic fallback).
 * Callers should surface `resolution` diagnostics (alert + durable runtime log).
 * Hard failures (e.g. Web Crypto unavailable) still reject the promise.
 */
export async function hydrateGraphDocTypePacks(
  doc: TGraphDoc,
  packs: readonly TypePackFilePayload[],
  options: HydrateGraphDocTypePacksOptions = {}
): Promise<HydrateGraphDocTypePacksResult> {
  const candidates: TypePackCandidate[] = []
  const parsedPacks: Array<{ pack: TTypePack; integrity: string; source: string }> = []

  for (const payload of packs) {
    const integrity = await sha256IntegrityBytes(payload.bytes)
    let json: unknown
    try {
      json = payload.json ?? decodeJson(payload.bytes, payload.source)
    } catch {
      // Unreadable bytes → invalid candidate diagnostic; keep opening the doc.
      candidates.push({
        pack: { kind: 'typograph.type-pack', id: `unreadable:${payload.source}` },
        integrity,
        source: payload.source,
        layer: 'document',
      })
      continue
    }
    const parsed = TypePackSchema.safeParse(json)
    if (!parsed.success) {
      candidates.push({
        pack: json,
        integrity,
        source: payload.source,
        layer: 'document',
      })
      continue
    }

    parsedPacks.push({ pack: parsed.data, integrity, source: payload.source })
    candidates.push({
      pack: parsed.data,
      integrity,
      source: payload.source,
      layer: 'document',
    })
  }

  let extension =
    readTypeSystemExtension(doc.extensions) ??
    emptyTypeSystemExtension({
      dependencies: doc.typeDependencies,
    })

  // Prefer already-embedded packs when open-time files are absent for a dependency.
  for (const embedded of extension.packs) {
    if (
      candidates.some((candidate) => {
        if (typeof candidate.pack !== 'object' || candidate.pack === null) return false
        return 'id' in candidate.pack && (candidate.pack as { id?: string }).id === embedded.id
      })
    ) {
      continue
    }
    candidates.push({
      pack: embedded.pack,
      integrity: embedded.integrity,
      source: embedded.source?.label ?? `embedded:${embedded.id}`,
      layer: 'document',
    })
  }

  const baseRequirements: TypePackRequirement[] = [...(doc.typeDependencies ?? [])]

  if (options.synthesizeRequirementsFromPacks) {
    const known = new Set(
      baseRequirements
        .map((requirement) => (typeof requirement.id === 'string' ? requirement.id : undefined))
        .filter((id): id is string => Boolean(id))
    )
    for (const entry of parsedPacks) {
      if (known.has(entry.pack.id)) continue
      baseRequirements.push({
        id: entry.pack.id,
        version: entry.pack.version,
        integrity: entry.integrity,
      })
      known.add(entry.pack.id)
    }
  }

  const resolution = resolveTypePacks(candidates, baseRequirements)

  for (const entry of parsedPacks) {
    extension = upsertEmbeddedPack(extension, {
      pack: entry.pack,
      integrity: entry.integrity,
      source: { kind: 'file', label: entry.source },
      modifiability: 'open',
    })
  }

  const typeDependencies = options.synthesizeRequirementsFromPacks
    ? upsertTypeDependencies(doc.typeDependencies, parsedPacks)
    : doc.typeDependencies

  const hadExtension = Boolean(readTypeSystemExtension(doc.extensions))
  const shouldPersistExtension = hadExtension || extension.packs.length > 0

  let nextDoc: TGraphDoc = {
    ...doc,
    typeDependencies,
    ...(shouldPersistExtension
      ? {
          extensions: writeTypeSystemExtension(doc.extensions, {
            ...extension,
            schemaVersion: TYPE_SYSTEM_EXTENSION_SCHEMA_VERSION,
            ...(typeDependencies
              ? { dependencies: extension.dependencies ?? typeDependencies }
              : {}),
          }),
        }
      : {}),
  }

  // Seed overrides from previously flattened FQ types, then rematerialize.
  if (shouldPersistExtension) {
    nextDoc = reconcileTypeSystemExtension(nextDoc)
  }

  return {
    doc: nextDoc,
    resolution,
  }
}

export function formatTypePackDiagnostics(resolution: TypeResolutionResult): string {
  if (resolution.ok) return ''
  const lines = resolution.diagnostics.map((diagnostic) => diagnostic.message)
  const unique = [...new Set(lines)]
  return unique.join('\n')
}
