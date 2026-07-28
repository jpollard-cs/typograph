import { z } from 'zod'

import { GraphDoc, type TGraphDoc } from '../graphSchema'
import { migrateToDoc } from '../migrations'
import {
  CURRENT_DOCUMENT_SCHEMA_VERSION,
  TYPOGRAPH_DOCUMENT_KIND,
  TypographDocumentSchema,
  type TTypographDocument,
} from './schema'
import { compareSemVer } from './versions'

import type { JsonValue } from '../typeSystem/schemas'

export type DocumentContractErrorCode =
  | 'history-present'
  | 'invalid-document'
  | 'runtime-too-old'
  | 'unsupported-document'
  | 'unsupported-target'

export class DocumentContractError extends Error {
  readonly code: DocumentContractErrorCode
  readonly issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>

  constructor(
    code: DocumentContractErrorCode,
    message: string,
    issues: ReadonlyArray<{ path: PropertyKey[]; message: string }> = []
  ) {
    super(message)
    this.name = 'DocumentContractError'
    this.code = code
    this.issues = issues
  }
}

export interface CreateDocumentOptions {
  createdWith: string
  title?: string
}

export interface DocumentInspection {
  eventHistoryCount: number
  format: 'canonical' | 'legacy'
  migrationRequired: boolean
  schemaVersion: string
}

export interface MigrateDocumentOptions {
  createdWith: string
  discardHistory?: boolean
  targetVersion?: string
}

export interface MigrationResult {
  changed: boolean
  document: TTypographDocument
  from: string
  to: string
}

const LEGACY_KNOWN_FIELDS = new Set([
  'configuration',
  'events',
  'extensions',
  'kind',
  'metadata',
  'snapshot',
  'templates',
  'theme',
  'title',
  'typeDependencies',
  'version',
])

function formatIssues(issues: z.core.$ZodIssue[]): string {
  return issues
    .slice(0, 8)
    .map((issue) => `${issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''}${issue.message}`)
    .join('; ')
}

function invalidDocument(label: string, error: z.ZodError): DocumentContractError {
  return new DocumentContractError(
    'invalid-document',
    `${label}: ${formatIssues(error.issues)}`,
    error.issues
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function mergeRecordFields(base: unknown, update: unknown): unknown {
  if (!isRecord(base) || !isRecord(update)) return update
  const merged: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(update)) {
    merged[key] = mergeRecordFields(base[key], value)
  }
  return merged
}

function normalizeLegacyArrowDirections(raw: unknown): unknown {
  if (!isRecord(raw) || !isRecord(raw.snapshot) || !Array.isArray(raw.snapshot.edges)) return raw

  const migrationMap: Record<string, 'to-target' | 'to-source' | 'both'> = {
    backward: 'to-source',
    bidirectional: 'both',
    forward: 'to-target',
  }
  const legacyEdges: unknown[] = raw.snapshot.edges
  const edges = legacyEdges.map((value) => {
    if (!isRecord(value) || !isRecord(value.style)) return value
    const direction = value.style.arrowDirection
    if (typeof direction !== 'string' || !migrationMap[direction]) return value
    return {
      ...value,
      style: { ...value.style, arrowDirection: migrationMap[direction] },
    }
  })

  return { ...raw, snapshot: { ...raw.snapshot, edges } }
}

export function parseCanonicalDocument(raw: unknown): TTypographDocument {
  const parsed = TypographDocumentSchema.safeParse(raw)
  if (!parsed.success) throw invalidDocument('Invalid Typograph document', parsed.error)
  return parsed.data
}

export function parseLegacyDocument(raw: unknown): TGraphDoc {
  const parsed = GraphDoc.safeParse(normalizeLegacyArrowDirections(raw))
  if (!parsed.success) throw invalidDocument('Invalid legacy Typograph document', parsed.error)
  return parsed.data
}

export function inspectDocument(raw: unknown): DocumentInspection {
  if (!isRecord(raw)) {
    throw new DocumentContractError('unsupported-document', 'Document root must be a JSON object')
  }
  if (raw.kind === TYPOGRAPH_DOCUMENT_KIND) {
    const document = parseCanonicalDocument(raw)
    return {
      eventHistoryCount: 0,
      format: 'canonical',
      migrationRequired: false,
      schemaVersion: document.schemaVersion,
    }
  }
  if (raw.kind === 'orchestrator.graph') {
    const document = parseLegacyDocument(raw)
    return {
      eventHistoryCount: document.events.length,
      format: 'legacy',
      migrationRequired: true,
      schemaVersion: document.version,
    }
  }
  throw new DocumentContractError(
    'unsupported-document',
    `Unsupported document kind '${typeof raw.kind === 'string' ? raw.kind : '(missing)'}'`
  )
}

export function assertRuntimeCompatibility(
  document: TTypographDocument,
  runtimeVersion: string
): void {
  if (
    document.minimumRuntimeVersion &&
    compareSemVer(runtimeVersion, document.minimumRuntimeVersion) < 0
  ) {
    throw new DocumentContractError(
      'runtime-too-old',
      `Document requires Typograph ${document.minimumRuntimeVersion} or newer; this runtime is ${runtimeVersion}`
    )
  }
}

export function createDocument(options: CreateDocumentOptions): TTypographDocument {
  return TypographDocumentSchema.parse({
    kind: TYPOGRAPH_DOCUMENT_KIND,
    schemaVersion: CURRENT_DOCUMENT_SCHEMA_VERSION,
    createdWith: options.createdWith,
    title: options.title ?? 'New Diagram',
    theme: 'neutral',
    snapshot: { nodes: [], edges: [] },
    configuration: {},
    extensions: {},
  })
}

/**
 * Adapt a canonical source document to the current in-browser graph model.
 * Session history is intentionally empty because it is not canonical data.
 */
export function toRuntimeGraphDocument(document: TTypographDocument): TGraphDoc {
  const parsed = parseCanonicalDocument(document)
  return GraphDoc.parse({
    kind: 'orchestrator.graph',
    version: '1.1.0',
    title: parsed.title ?? 'Untitled',
    theme: parsed.theme ?? 'neutral',
    snapshot: parsed.snapshot,
    events: [],
    configuration: parsed.configuration,
    typeDependencies: parsed.typeDependencies,
    templates: parsed.templates,
    metadata: parsed.metadata,
    extensions: parsed.extensions,
  })
}

/**
 * Merge an edited runtime graph into its canonical source envelope. Unknown
 * canonical fields and unknown node/edge fields are retained by ID.
 */
export function mergeRuntimeGraphDocument(
  source: TTypographDocument,
  runtime: TGraphDoc
): TTypographDocument {
  const canonical = parseCanonicalDocument(source)
  const graph = parseLegacyDocument(runtime)
  const sourceNodes = new Map(canonical.snapshot.nodes.map((node) => [node.id, node]))
  const sourceEdges = new Map(canonical.snapshot.edges.map((edge) => [edge.id, edge]))

  const nodes = graph.snapshot.nodes.map((node) =>
    mergeRecordFields(sourceNodes.get(node.id), node)
  )
  const edges = graph.snapshot.edges.map((edge) =>
    mergeRecordFields(sourceEdges.get(edge.id), edge)
  )

  return parseCanonicalDocument({
    ...canonical,
    title: graph.title,
    theme: graph.theme,
    snapshot: { ...canonical.snapshot, nodes, edges },
    configuration: mergeRecordFields(canonical.configuration, graph.configuration),
    typeDependencies: graph.typeDependencies ?? canonical.typeDependencies,
    extensions: mergeRecordFields(
      canonical.extensions,
      graph.extensions ?? {}
    ) as TTypographDocument['extensions'],
  })
}

function jsonValue(value: unknown): JsonValue {
  return value as JsonValue
}

/**
 * Prepare a runtime value for JsonValue schemas.
 * - Object keys with `undefined` are omitted (normal optional DTO fields).
 * - `undefined` inside arrays is rejected — JSON never has that, so it indicates
 *   a mapper/runtime bug rather than a serializable document.
 */
function stripUndefinedJson(value: unknown, path = '$'): unknown {
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      if (entry === undefined) {
        throw new DocumentContractError(
          'invalid-document',
          `Invalid Typograph document: ${path}[${index}] is undefined (arrays must not contain undefined)`
        )
      }
      return stripUndefinedJson(entry, `${path}[${index}]`)
    })
  }
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .map(([key, entry]) => [key, stripUndefinedJson(entry, `${path}.${key}`)])
  )
}

function migrateLegacy(legacy: TGraphDoc, options: MigrateDocumentOptions): TTypographDocument {
  if (legacy.events.length > 0 && !options.discardHistory) {
    throw new DocumentContractError(
      'history-present',
      `Legacy document contains ${legacy.events.length} session event${legacy.events.length === 1 ? '' : 's'}; rerun with --discard-history after preserving any history you need`
    )
  }

  const unknownFields = Object.fromEntries(
    Object.entries(legacy)
      .filter(([key]) => !LEGACY_KNOWN_FIELDS.has(key))
      .map(([key, value]) => [key, jsonValue(value)])
  )
  const legacyExtension: Record<string, JsonValue> = {
    sourceKind: 'orchestrator.graph',
    sourceVersion: legacy.version,
  }
  if (Object.keys(unknownFields).length > 0) legacyExtension.unknownFields = unknownFields

  const runtimeExtensions =
    legacy.extensions && typeof legacy.extensions === 'object' && !Array.isArray(legacy.extensions)
      ? (stripUndefinedJson(legacy.extensions) as Record<string, JsonValue>)
      : {}

  const parsed = TypographDocumentSchema.safeParse(
    stripUndefinedJson({
      kind: TYPOGRAPH_DOCUMENT_KIND,
      schemaVersion: CURRENT_DOCUMENT_SCHEMA_VERSION,
      createdWith: options.createdWith,
      title: legacy.title,
      theme: legacy.theme,
      snapshot: legacy.snapshot,
      configuration: legacy.configuration ?? {},
      typeDependencies: legacy.typeDependencies,
      templates: legacy.templates,
      metadata: legacy.metadata,
      extensions: {
        ...runtimeExtensions,
        '@typograph/legacy': legacyExtension,
      },
    })
  )
  if (!parsed.success) throw invalidDocument('Invalid Typograph document', parsed.error)
  return parsed.data
}

export function migrateDocument(raw: unknown, options: MigrateDocumentOptions): MigrationResult {
  if (isRecord(raw) && raw.kind === TYPOGRAPH_DOCUMENT_KIND) {
    const document = parseCanonicalDocument(raw)
    const targetVersion = options.targetVersion ?? document.schemaVersion
    if (document.schemaVersion !== targetVersion) {
      throw new DocumentContractError(
        'unsupported-target',
        `Downgrading document schema ${document.schemaVersion} to ${targetVersion} is not supported`
      )
    }
    return { changed: false, document, from: document.schemaVersion, to: targetVersion }
  }

  const targetVersion = options.targetVersion ?? CURRENT_DOCUMENT_SCHEMA_VERSION
  if (targetVersion !== CURRENT_DOCUMENT_SCHEMA_VERSION) {
    throw new DocumentContractError(
      'unsupported-target',
      `Migration target '${targetVersion}' is not supported; available target: ${CURRENT_DOCUMENT_SCHEMA_VERSION}`
    )
  }

  const legacy = parseLegacyDocument(raw)
  return {
    changed: true,
    document: migrateLegacy(legacy, options),
    from: legacy.version,
    to: targetVersion,
  }
}

function sortJsonValue(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(sortJsonValue)
  if (value === null || typeof value !== 'object') return value

  return Object.fromEntries(
    Object.keys(value)
      .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
      .map((key) => [key, sortJsonValue(value[key])])
  )
}

export function serializeDocument(document: TTypographDocument): string {
  const parsed = parseCanonicalDocument(document)
  return `${JSON.stringify(sortJsonValue(jsonValue(parsed)), null, 2)}\n`
}

/**
 * Load a website/runtime graph document from parsed JSON.
 *
 * Canonical `typograph.document` files go through the document contract so adjunct fields
 * (`typeDependencies`, `metadata`, `templates`, …) survive. Legacy `orchestrator.graph` and
 * older snapshot shapes keep using `migrateToDoc`, which preserves session event history.
 *
 * A payload that declares `kind: "typograph.document"` but fails validation is rejected rather
 * than falling through to the legacy V0 path (which would silently drop contract fields).
 */
export function loadGraphDocFromJson(raw: unknown): TGraphDoc {
  if (isRecord(raw) && raw.kind === TYPOGRAPH_DOCUMENT_KIND) {
    const { document } = migrateDocument(raw, {
      // Unused for already-canonical documents; required by the migrate API for legacy inputs.
      createdWith: typeof raw.createdWith === 'string' ? raw.createdWith : '0.0.0',
    })
    return toRuntimeGraphDocument(document)
  }

  return migrateToDoc(raw)
}

/**
 * Serialize a runtime graph as a canonical Typograph document.
 *
 * Session event history is discarded: it is not part of the portable document contract.
 */
export function exportGraphDocAsTypographDocument(
  doc: TGraphDoc,
  options: { createdWith: string }
): string {
  const { document } = migrateDocument(doc, {
    createdWith: options.createdWith,
    discardHistory: true,
  })
  return serializeDocument(document)
}
