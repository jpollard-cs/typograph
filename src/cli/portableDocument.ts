import { createHash } from 'node:crypto'
import { lstat, readFile, realpath } from 'node:fs/promises'
import path from 'node:path'

import { isContainedPath } from './pathSecurity'
import { resolveProjectTypeSystem, resolvedPackDependencies } from './projectTypeSystem'
import { findProjectRoot } from './typeSystemFiles'
import {
  assertRuntimeCompatibility,
  inspectDocument,
  migrateDocument,
  parseCanonicalDocument,
  serializeDocument,
  type TTypographDocument,
} from '../core/document'
import {
  ExactVersionSchema,
  materializeTypeDefinitions,
  mergeTypeDefinitions,
} from '../core/typeSystem'

const BUNDLED_TYPE_SYSTEM_EXTENSION = '@typograph/type-system'
const EJECT_TEMPLATE_FILE = 'viewer-template.html'
const EJECT_TEMPLATE_MANIFEST = 'template-manifest.json'
const MAX_EJECT_TEMPLATE_BYTES = 32 * 1024 * 1024

interface EjectTemplateManifest {
  schemaVersion: 1
  template: {
    bytes: number
    file: string
    sha256: string
  }
}

export interface BundlePortableDocumentOptions {
  frozenLockfile?: boolean
  runtimeVersion: string
  sourceDirectory: string
}

export interface EjectedDocument {
  digest: string
  html: string
  sourceJson: string
}

export class PortableDocumentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PortableDocumentError'
  }
}

function sha256Hex(value: Uint8Array | string): string {
  return createHash('sha256').update(value).digest('hex')
}

function countOccurrences(value: string, search: string): number {
  return value.split(search).length - 1
}

function assertTemplatePlaceholder(template: string, placeholder: string): void {
  if (countOccurrences(template, placeholder) !== 1) {
    throw new PortableDocumentError(
      `Eject template must contain exactly one ${placeholder} placeholder`
    )
  }
}

function isBundledTypeSystem(document: TTypographDocument): boolean {
  const extension = document.extensions[BUNDLED_TYPE_SYSTEM_EXTENSION]
  if (!extension || typeof extension !== 'object' || Array.isArray(extension)) return false
  if (extension.bundled !== true || !Array.isArray(extension.dependencies)) return false

  return JSON.stringify(extension.dependencies) === JSON.stringify(document.typeDependencies ?? [])
}

function markTypeSystemBundled(
  document: TTypographDocument,
  dependencies: NonNullable<TTypographDocument['typeDependencies']>,
  runtimeVersion: string
): TTypographDocument {
  const existing = document.extensions[BUNDLED_TYPE_SYSTEM_EXTENSION]
  const existingRecord =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {}

  return parseCanonicalDocument({
    ...document,
    createdWith: runtimeVersion,
    typeDependencies: dependencies.length > 0 ? dependencies : undefined,
    extensions: {
      ...document.extensions,
      [BUNDLED_TYPE_SYSTEM_EXTENSION]: {
        ...existingRecord,
        bundled: true,
        dependencies,
        schemaVersion:
          typeof existingRecord.schemaVersion === 'string'
            ? existingRecord.schemaVersion
            : '1.0.0',
      },
    },
  })
}

export function canonicalDocumentForRuntime(
  raw: unknown,
  runtimeVersion: string
): TTypographDocument {
  const inspection = inspectDocument(raw)
  const document =
    inspection.format === 'canonical'
      ? parseCanonicalDocument(raw)
      : migrateDocument(raw, { createdWith: runtimeVersion }).document
  assertRuntimeCompatibility(document, runtimeVersion)
  return document
}

export async function bundlePortableDocument(
  document: TTypographDocument,
  options: BundlePortableDocumentOptions
): Promise<TTypographDocument> {
  const canonical = parseCanonicalDocument(document)
  if (isBundledTypeSystem(canonical)) return canonical

  const projectRoot = await findProjectRoot(options.sourceDirectory)
  if (!projectRoot) {
    if ((canonical.typeDependencies?.length ?? 0) > 0) {
      throw new PortableDocumentError(
        'Document has external type-pack dependencies but no typograph.config.json project was found'
      )
    }
    return markTypeSystemBundled(canonical, [], options.runtimeVersion)
  }

  const project = await resolveProjectTypeSystem(projectRoot, {
    documentDependencies: canonical.typeDependencies,
    frozen: options.frozenLockfile,
  })
  if (!project.resolution.ok) {
    throw new PortableDocumentError(
      project.resolution.diagnostics.map((diagnostic) => diagnostic.message).join('; ')
    )
  }

  const resolvedDefinitions = materializeTypeDefinitions(project.resolution.types)
  const localDefinitions = canonical.configuration.nodeTypes ?? []
  const dependencies = resolvedPackDependencies(project.resolution.packs)
  const bundled = parseCanonicalDocument({
    ...canonical,
    configuration: {
      ...canonical.configuration,
      nodeTypes: mergeTypeDefinitions(resolvedDefinitions, localDefinitions),
    },
  })
  return markTypeSystemBundled(bundled, dependencies, options.runtimeVersion)
}

export function findExternalDocumentReferences(document: TTypographDocument): string[] {
  const references: string[] = []
  const pending: Array<{ path: string; value: unknown }> = [{ path: '$', value: document }]
  const externalPattern = /(?:https?:\/\/|ftp:\/\/|file:\/\/|blob:|(?:^|[\s("'])\/\/[^/])/i

  while (pending.length > 0) {
    const current = pending.pop()
    if (!current) break

    if (typeof current.value === 'string') {
      if (externalPattern.test(current.value)) references.push(current.path)
      continue
    }
    if (Array.isArray(current.value)) {
      current.value.forEach((value, index) => {
        pending.push({ path: `${current.path}[${index}]`, value })
      })
      continue
    }
    if (!current.value || typeof current.value !== 'object') continue

    Object.entries(current.value).forEach(([key, value]) => {
      pending.push({ path: `${current.path}.${key}`, value })
    })
  }

  return references.sort()
}

export function escapeJsonForHtmlScript(json: string): string {
  return json
    .replace(/&/g, '\\u0026')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function createEjectedDocument(
  template: string,
  document: TTypographDocument,
  runtimeVersion: string
): EjectedDocument {
  const canonical = parseCanonicalDocument(document)
  const parsedRuntimeVersion = ExactVersionSchema.safeParse(runtimeVersion)
  if (!parsedRuntimeVersion.success) {
    throw new PortableDocumentError('Eject runtime version is not a valid semantic version')
  }
  const sourceJson = serializeDocument(canonical)
  const digest = sha256Hex(sourceJson)

  assertTemplatePlaceholder(template, '__TYPOGRAPH_DOCUMENT_JSON__')
  assertTemplatePlaceholder(template, '__TYPOGRAPH_RUNTIME_VERSION__')
  assertTemplatePlaceholder(template, '__TYPOGRAPH_SCHEMA_VERSION__')
  assertTemplatePlaceholder(template, '__TYPOGRAPH_SOURCE_SHA256__')

  const html = template
    .replace('__TYPOGRAPH_DOCUMENT_JSON__', escapeJsonForHtmlScript(sourceJson))
    .replace('__TYPOGRAPH_RUNTIME_VERSION__', parsedRuntimeVersion.data)
    .replace('__TYPOGRAPH_SCHEMA_VERSION__', canonical.schemaVersion)
    .replace('__TYPOGRAPH_SOURCE_SHA256__', digest)

  return { digest, html, sourceJson }
}

export async function loadEjectTemplate(ejectDirectory: string): Promise<string> {
  const root = await realpath(path.resolve(ejectDirectory))
  const manifestPath = path.join(root, EJECT_TEMPLATE_MANIFEST)
  const manifestStats = await lstat(manifestPath)
  if (!manifestStats.isFile() || manifestStats.isSymbolicLink()) {
    throw new PortableDocumentError('Eject template manifest is not a regular file')
  }

  const manifestBytes = await readFile(manifestPath)
  if (manifestBytes.byteLength > 1024 * 1024) {
    throw new PortableDocumentError('Eject template manifest exceeds 1 MiB')
  }

  let manifest: EjectTemplateManifest
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8')) as EjectTemplateManifest
  } catch {
    throw new PortableDocumentError('Eject template manifest is invalid JSON')
  }

  if (
    !manifest ||
    typeof manifest !== 'object' ||
    manifest.schemaVersion !== 1 ||
    manifest.template?.file !== EJECT_TEMPLATE_FILE ||
    !Number.isSafeInteger(manifest.template.bytes) ||
    manifest.template.bytes <= 0 ||
    manifest.template.bytes > MAX_EJECT_TEMPLATE_BYTES ||
    !/^[a-f0-9]{64}$/.test(manifest.template.sha256)
  ) {
    throw new PortableDocumentError('Eject template manifest is invalid')
  }

  const templatePath = path.resolve(root, manifest.template.file)
  if (!isContainedPath(root, templatePath)) {
    throw new PortableDocumentError('Eject template escapes its package directory')
  }
  const templateStats = await lstat(templatePath)
  if (!templateStats.isFile() || templateStats.isSymbolicLink()) {
    throw new PortableDocumentError('Eject template is not a regular file')
  }
  const canonicalTemplatePath = await realpath(templatePath)
  if (!isContainedPath(root, canonicalTemplatePath)) {
    throw new PortableDocumentError('Eject template escapes its package directory')
  }

  const templateBytes = await readFile(canonicalTemplatePath)
  if (
    templateBytes.byteLength !== manifest.template.bytes ||
    sha256Hex(templateBytes) !== manifest.template.sha256
  ) {
    throw new PortableDocumentError('Eject template failed its integrity check')
  }

  return templateBytes.toString('utf8')
}
