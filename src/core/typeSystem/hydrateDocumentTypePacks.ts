import { sha256IntegrityBytes } from './integrity'
import { materializeTypeDefinitions, mergeTypeDefinitions } from './materialize'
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
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown
  } catch (error) {
    throw new Error(
      `Failed to parse type pack '${source}': ${error instanceof Error ? error.message : String(error)}`
    )
  }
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
 * Resolve selected type-pack files against a runtime graph document and merge
 * materialized pack types into `configuration.nodeTypes`.
 *
 * Soft-fails: the document is always returned; check `resolution.ok` / diagnostics.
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
    const json = payload.json ?? decodeJson(payload.bytes, payload.source)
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
  const materialized = materializeTypeDefinitions(resolution.types)
  const localDefinitions = doc.configuration?.nodeTypes ?? []
  const nodeTypes = mergeTypeDefinitions(materialized, localDefinitions)

  const typeDependencies = options.synthesizeRequirementsFromPacks
    ? upsertTypeDependencies(doc.typeDependencies, parsedPacks)
    : doc.typeDependencies

  return {
    doc: {
      ...doc,
      typeDependencies,
      configuration: {
        ...doc.configuration,
        nodeTypes,
      },
    },
    resolution,
  }
}

export function formatTypePackDiagnostics(resolution: TypeResolutionResult): string {
  if (resolution.ok) return ''
  const lines = resolution.diagnostics.map((diagnostic) => diagnostic.message)
  const unique = [...new Set(lines)]
  return unique.join('\n')
}
