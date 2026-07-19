import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { Command } from 'commander'

import { readDocumentJson, writeNewDocumentFile } from './documentFiles'
import { errorMessage, type CliIO } from './io'
import {
  bundlePortableDocument,
  canonicalDocumentForRuntime,
  createEjectedDocument,
  findExternalDocumentReferences,
  loadEjectTemplate,
} from './portableDocument'
import { serializeDocument } from '../core/document'

export interface PortableCommandDependencies {
  cwd?: () => string
  ejectDirectory?: string
  runtimeVersion: string
}

interface BundleOptions {
  frozenLockfile?: boolean
  output?: string
}

interface EjectOptions extends BundleOptions {
  strictPortable?: boolean
}

function packagedEjectDirectory(): string {
  return fileURLToPath(new URL('../eject/', import.meta.url))
}

function sourceStem(filePath: string): string {
  const base = path.basename(filePath)
  if (base.endsWith('.typograph.json')) return base.slice(0, -'.typograph.json'.length)
  if (base.endsWith('.json')) return base.slice(0, -'.json'.length)
  return base
}

function outputPathFor(
  sourcePath: string,
  output: string | undefined,
  cwd: string,
  kind: 'bundle' | 'eject'
): string {
  if (output) return path.resolve(cwd, output)
  const suffix = kind === 'bundle' ? '.bundled.typograph.json' : '.html'
  return path.join(path.dirname(sourcePath), `${sourceStem(sourcePath)}${suffix}`)
}

function fail(io: CliIO, prefix: string, error: unknown): void {
  io.error(`${prefix}: ${errorMessage(error)}`)
  io.setExitCode(1)
}

async function loadBundledDocument(
  filename: string,
  options: BundleOptions,
  dependencies: PortableCommandDependencies
) {
  const cwd = dependencies.cwd?.() ?? process.cwd()
  const loaded = await readDocumentJson(path.resolve(cwd, filename))
  const canonical = canonicalDocumentForRuntime(loaded.value, dependencies.runtimeVersion)
  const document = await bundlePortableDocument(canonical, {
    frozenLockfile: options.frozenLockfile,
    runtimeVersion: dependencies.runtimeVersion,
    sourceDirectory: path.dirname(loaded.filePath),
  })
  return { cwd, document, loaded }
}

export function registerPortableCommands(
  program: Command,
  io: CliIO,
  dependencies: PortableCommandDependencies
): void {
  program
    .command('bundle')
    .description('Embed resolved type definitions into a portable one-file document')
    .argument('<file>', 'Typograph JSON document')
    .option('-o, --output <file>', 'Write to a specific JSON file')
    .option('--frozen-lockfile', 'Require project artifacts to match typograph.lock.json')
    .action(async (filename: string, options: BundleOptions) => {
      try {
        const { cwd, document, loaded } = await loadBundledDocument(filename, options, dependencies)
        const output = outputPathFor(loaded.filePath, options.output, cwd, 'bundle')
        if (!output.endsWith('.json')) throw new Error('Bundle output must end with .json')
        await writeNewDocumentFile(output, serializeDocument(document))
        io.output(`Bundled ${output}`)
      } catch (error) {
        fail(io, 'Bundle failed', error)
      }
    })

  program
    .command('eject')
    .description('Create a read-only, self-contained offline HTML diagram')
    .argument('<file>', 'Typograph JSON document')
    .option('-o, --output <file>', 'Write to a specific HTML file')
    .option('--frozen-lockfile', 'Require project artifacts to match typograph.lock.json')
    .option('--strict-portable', 'Require no URL-like external references in the bundled document')
    .action(async (filename: string, options: EjectOptions) => {
      try {
        const { cwd, document, loaded } = await loadBundledDocument(filename, options, dependencies)
        if (options.strictPortable) {
          const references = findExternalDocumentReferences(document)
          if (references.length > 0) {
            throw new Error(
              `Strict portable mode rejected URL-like external references at ${references.slice(0, 8).join(', ')}; embed or remove them, or eject without --strict-portable`
            )
          }
        }

        const template = await loadEjectTemplate(
          dependencies.ejectDirectory ?? packagedEjectDirectory()
        )
        const ejected = createEjectedDocument(template, document, dependencies.runtimeVersion)
        const output = outputPathFor(loaded.filePath, options.output, cwd, 'eject')
        if (!output.endsWith('.html')) throw new Error('Eject output must end with .html')
        await writeNewDocumentFile(output, ejected.html)
        io.output(`Ejected ${output} (sha256-${ejected.digest})`)
      } catch (error) {
        fail(io, 'Eject failed', error)
      }
    })
}
