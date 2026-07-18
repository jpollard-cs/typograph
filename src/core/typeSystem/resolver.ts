import {
  ExactVersionSchema,
  IntegritySchema,
  PackIdSchema,
  TypePackSchema,
  type TTypePack,
  type TTypePackType,
} from './schemas'

export const RESOLUTION_LAYERS = ['builtin', 'user', 'project', 'document'] as const

export type ResolutionLayer = (typeof RESOLUTION_LAYERS)[number]

export interface TypePackCandidate {
  pack: unknown
  integrity: unknown
  source: string
  layer: ResolutionLayer
}

export interface TypePackRequirement {
  id: unknown
  version?: unknown
  integrity?: unknown
}

export type TypeResolutionDiagnosticCode =
  | 'ambiguous-version'
  | 'conflicting-requirement'
  | 'duplicate-pack'
  | 'duplicate-type-id'
  | 'integrity-mismatch'
  | 'invalid-candidate'
  | 'invalid-requirement'
  | 'missing-pack'
  | 'version-mismatch'

export interface TypeResolutionDiagnostic {
  code: TypeResolutionDiagnosticCode
  message: string
  packId?: string
  source?: string
}

export interface ResolvedTypePack {
  pack: TTypePack
  integrity: string
  source: string
  layer: ResolutionLayer
}

export interface ResolvedTypeDefinition {
  id: string
  localId: string
  packId: string
  packVersion: string
  packIntegrity: string
  definition: TTypePackType
}

export interface TypeResolutionResult {
  ok: boolean
  packs: ResolvedTypePack[]
  types: ResolvedTypeDefinition[]
  typesById: Readonly<Record<string, ResolvedTypeDefinition>>
  diagnostics: TypeResolutionDiagnostic[]
}

interface ValidRequirement {
  id: string
  version?: string
  integrity?: string
}

const LAYER_PRIORITY: Readonly<Record<ResolutionLayer, number>> = {
  builtin: 0,
  user: 1,
  project: 2,
  document: 3,
}

function describeIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): string {
  return issues
    .slice(0, 3)
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''
      return `${path}${issue.message}`
    })
    .join('; ')
}

function candidatePackId(pack: unknown): string | undefined {
  if (typeof pack !== 'object' || pack === null || !('id' in pack)) return undefined
  return typeof pack.id === 'string' ? pack.id : undefined
}

function validateCandidates(
  candidates: readonly TypePackCandidate[],
  diagnostics: TypeResolutionDiagnostic[]
): ResolvedTypePack[] {
  const valid: ResolvedTypePack[] = []

  candidates.forEach((candidate) => {
    const pack = TypePackSchema.safeParse(candidate.pack)
    const integrity = IntegritySchema.safeParse(candidate.integrity)
    const sourceValid = candidate.source.length > 0 && candidate.source.length <= 1024
    const layerValid = RESOLUTION_LAYERS.includes(candidate.layer)

    if (!pack.success || !integrity.success || !sourceValid || !layerValid) {
      const details: string[] = []
      if (!pack.success) details.push(describeIssues(pack.error.issues))
      if (!integrity.success) details.push(describeIssues(integrity.error.issues))
      if (!sourceValid)
        details.push('source: Expected a non-empty source no longer than 1024 chars')
      if (!layerValid) details.push(`layer: Unsupported resolution layer '${candidate.layer}'`)
      diagnostics.push({
        code: 'invalid-candidate',
        packId: candidatePackId(candidate.pack),
        source: candidate.source,
        message: `Invalid type-pack candidate from '${candidate.source}': ${details.join('; ')}`,
      })
      return
    }

    valid.push({
      pack: pack.data,
      integrity: integrity.data,
      source: candidate.source,
      layer: candidate.layer,
    })
  })

  return valid
}

function parseRequirement(
  requirement: TypePackRequirement,
  diagnostics: TypeResolutionDiagnostic[]
): ValidRequirement | undefined {
  const id = PackIdSchema.safeParse(requirement.id)
  const version =
    requirement.version === undefined
      ? undefined
      : ExactVersionSchema.safeParse(requirement.version)
  const integrity =
    requirement.integrity === undefined
      ? undefined
      : IntegritySchema.safeParse(requirement.integrity)

  if (!id.success || (version && !version.success) || (integrity && !integrity.success)) {
    const details: string[] = []
    if (!id.success) details.push(describeIssues(id.error.issues))
    if (version && !version.success) details.push(describeIssues(version.error.issues))
    if (integrity && !integrity.success) details.push(describeIssues(integrity.error.issues))
    diagnostics.push({
      code: 'invalid-requirement',
      packId: typeof requirement.id === 'string' ? requirement.id : undefined,
      message: `Invalid type-pack requirement: ${details.join('; ')}`,
    })
    return undefined
  }

  return {
    id: id.data,
    version: version?.data,
    integrity: integrity?.data,
  }
}

function mergeRequirements(
  requirements: readonly TypePackRequirement[],
  diagnostics: TypeResolutionDiagnostic[]
): ValidRequirement[] {
  const byId = new Map<string, ValidRequirement>()

  requirements.forEach((requirement) => {
    const parsed = parseRequirement(requirement, diagnostics)
    if (!parsed) return

    const existing = byId.get(parsed.id)
    if (!existing) {
      byId.set(parsed.id, parsed)
      return
    }

    const versionConflict =
      existing.version !== undefined &&
      parsed.version !== undefined &&
      existing.version !== parsed.version
    const integrityConflict =
      existing.integrity !== undefined &&
      parsed.integrity !== undefined &&
      existing.integrity !== parsed.integrity

    if (versionConflict || integrityConflict) {
      diagnostics.push({
        code: 'conflicting-requirement',
        packId: parsed.id,
        message: `Conflicting requirements were provided for '${parsed.id}'`,
      })
      return
    }

    byId.set(parsed.id, {
      id: parsed.id,
      version: existing.version ?? parsed.version,
      integrity: existing.integrity ?? parsed.integrity,
    })
  })

  return [...byId.values()].sort((left, right) => left.id.localeCompare(right.id))
}

function distinctValues(values: readonly string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right))
}

function selectPack(
  requirement: ValidRequirement,
  candidates: readonly ResolvedTypePack[],
  diagnostics: TypeResolutionDiagnostic[]
): ResolvedTypePack | undefined {
  let matching = candidates.filter((candidate) => candidate.pack.id === requirement.id)

  if (matching.length === 0) {
    diagnostics.push({
      code: 'missing-pack',
      packId: requirement.id,
      message: `No type pack was found for '${requirement.id}'`,
    })
    return undefined
  }

  if (requirement.version !== undefined) {
    const availableVersions = distinctValues(matching.map((candidate) => candidate.pack.version))
    matching = matching.filter((candidate) => candidate.pack.version === requirement.version)
    if (matching.length === 0) {
      diagnostics.push({
        code: 'version-mismatch',
        packId: requirement.id,
        message: `Type pack '${requirement.id}' requires ${requirement.version}; available: ${availableVersions.join(', ')}`,
      })
      return undefined
    }
  } else {
    const highestPriority = Math.max(
      ...matching.map((candidate) => LAYER_PRIORITY[candidate.layer])
    )
    matching = matching.filter((candidate) => LAYER_PRIORITY[candidate.layer] === highestPriority)

    const availableVersions = distinctValues(matching.map((candidate) => candidate.pack.version))
    if (availableVersions.length > 1) {
      diagnostics.push({
        code: 'ambiguous-version',
        packId: requirement.id,
        message: `Type pack '${requirement.id}' has multiple versions at the active resolution layer: ${availableVersions.join(', ')}`,
      })
      return undefined
    }
  }

  if (requirement.integrity !== undefined) {
    const availableIntegrities = distinctValues(matching.map((candidate) => candidate.integrity))
    matching = matching.filter((candidate) => candidate.integrity === requirement.integrity)
    if (matching.length === 0) {
      diagnostics.push({
        code: 'integrity-mismatch',
        packId: requirement.id,
        message: `Type pack '${requirement.id}' did not match its required integrity; available: ${availableIntegrities.join(', ')}`,
      })
      return undefined
    }
  }

  const artifacts = distinctValues(
    matching.map((candidate) => `${candidate.pack.version}\0${candidate.integrity}`)
  )
  if (artifacts.length > 1) {
    diagnostics.push({
      code: 'duplicate-pack',
      packId: requirement.id,
      message: `Type pack '${requirement.id}' resolves to multiple distinct artifacts`,
    })
    return undefined
  }

  return [...matching].sort((left, right) => {
    const priority = LAYER_PRIORITY[right.layer] - LAYER_PRIORITY[left.layer]
    if (priority !== 0) return priority
    return left.source.localeCompare(right.source)
  })[0]
}

function compareDiagnostics(
  left: TypeResolutionDiagnostic,
  right: TypeResolutionDiagnostic
): number {
  return (
    (left.packId ?? '').localeCompare(right.packId ?? '') ||
    left.code.localeCompare(right.code) ||
    (left.source ?? '').localeCompare(right.source ?? '') ||
    left.message.localeCompare(right.message)
  )
}

export function resolveTypePacks(
  candidates: readonly TypePackCandidate[],
  requirements: readonly TypePackRequirement[]
): TypeResolutionResult {
  const diagnostics: TypeResolutionDiagnostic[] = []
  const validCandidates = validateCandidates(candidates, diagnostics)
  const validRequirements = mergeRequirements(requirements, diagnostics)
  const packs = validRequirements
    .map((requirement) => selectPack(requirement, validCandidates, diagnostics))
    .filter((pack): pack is ResolvedTypePack => pack !== undefined)
    .sort((left, right) => left.pack.id.localeCompare(right.pack.id))

  const typeIds = new Set<string>()
  const types: ResolvedTypeDefinition[] = []

  packs.forEach((resolvedPack) => {
    resolvedPack.pack.types.forEach((definition) => {
      const id = `${resolvedPack.pack.id}/${definition.id}`
      if (typeIds.has(id)) {
        diagnostics.push({
          code: 'duplicate-type-id',
          packId: resolvedPack.pack.id,
          source: resolvedPack.source,
          message: `Fully qualified type ID '${id}' was defined more than once`,
        })
        return
      }

      typeIds.add(id)
      types.push({
        id,
        localId: definition.id,
        packId: resolvedPack.pack.id,
        packVersion: resolvedPack.pack.version,
        packIntegrity: resolvedPack.integrity,
        definition,
      })
    })
  })

  types.sort((left, right) => left.id.localeCompare(right.id))
  diagnostics.sort(compareDiagnostics)

  const typesById = Object.fromEntries(types.map((type) => [type.id, type]))
  return {
    ok: diagnostics.length === 0,
    packs,
    types,
    typesById,
    diagnostics,
  }
}

export function requirementsFromLockfile(lockfile: {
  typePacks?: ReadonlyArray<{ id: string; version: string; integrity: string }>
}): TypePackRequirement[] {
  return (lockfile.typePacks ?? []).map(({ id, version, integrity }) => ({
    id,
    version,
    integrity,
  }))
}
