import * as path from 'node:path'

import { Command } from 'commander'

import { readDocumentJson, writeDocumentFileAtomic, writeNewDocumentFile } from './documentFiles'
import { PROCESS_IO, errorMessage, type CliIO } from './io'
import {
  assertRuntimeCompatibility,
  createDocument,
  inspectDocument,
  migrateDocument,
  parseCanonicalDocument,
  serializeDocument,
} from '../core/document'

export interface DocumentCommandOptions {
  cwd?: () => string
  io?: CliIO
  runtimeVersion: string
}

function resolveFile(cwd: () => string, filename: string): string {
  return path.resolve(cwd(), filename)
}

function fail(io: CliIO, prefix: string, error: unknown): void {
  io.error(`${prefix}: ${errorMessage(error)}`)
  io.setExitCode(1)
}

function failValidation(io: CliIO, error: unknown, asJson: boolean): void {
  const message = errorMessage(error)
  if (asJson) {
    const code =
      error instanceof Error && 'code' in error && typeof error.code === 'string'
        ? error.code
        : 'invalid-document'
    io.output(JSON.stringify({ error: { code, message }, valid: false }, null, 2))
  } else {
    io.error(`Validation failed: ${message}`)
  }
  io.setExitCode(1)
}

export function registerDocumentCommands(program: Command, options: DocumentCommandOptions): void {
  const cwd = options.cwd ?? (() => process.cwd())
  const io = options.io ?? PROCESS_IO
  const runtimeVersion = options.runtimeVersion

  program
    .command('new <filename>')
    .description('Create a canonical Typograph document')
    .option('--title <title>', 'Set the diagram title')
    .action(async (filename: string, commandOptions: { title?: string }) => {
      try {
        const filePath = resolveFile(cwd, filename)
        if (!filePath.endsWith('.json')) throw new Error('Filename must end with .json')
        const document = createDocument({
          createdWith: runtimeVersion,
          title: commandOptions.title,
        })
        await writeNewDocumentFile(filePath, serializeDocument(document))
        io.output(`Created ${filePath}`)
      } catch (error) {
        fail(io, 'Create failed', error)
      }
    })

  program
    .command('validate <filename>')
    .description('Validate a canonical or supported legacy Typograph document')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, commandOptions: { json?: boolean }) => {
      try {
        const loaded = await readDocumentJson(resolveFile(cwd, filename))
        const inspection = inspectDocument(loaded.value)
        if (inspection.format === 'canonical') {
          assertRuntimeCompatibility(parseCanonicalDocument(loaded.value), runtimeVersion)
        }
        const result = {
          eventHistoryCount: inspection.eventHistoryCount,
          format: inspection.format,
          migrationRequired: inspection.migrationRequired,
          path: loaded.filePath,
          schemaVersion: inspection.schemaVersion,
          valid: true,
        }
        io.output(
          commandOptions.json
            ? JSON.stringify(result, null, 2)
            : inspection.migrationRequired
              ? `Valid legacy Typograph document (${inspection.schemaVersion}); migration required`
              : `Valid Typograph document schema ${inspection.schemaVersion}`
        )
      } catch (error) {
        failValidation(io, error, commandOptions.json === true)
      }
    })

  program
    .command('format <filename>')
    .description('Check or write canonical deterministic JSON formatting')
    .option('--check', 'Exit nonzero when formatting differs')
    .option('--write', 'Atomically replace the document with formatted JSON')
    .action(async (filename: string, commandOptions: { check?: boolean; write?: boolean }) => {
      try {
        if (Boolean(commandOptions.check) === Boolean(commandOptions.write)) {
          throw new Error('Choose exactly one of --check or --write')
        }
        const loaded = await readDocumentJson(resolveFile(cwd, filename))
        const formatted = serializeDocument(parseCanonicalDocument(loaded.value))
        const matches = loaded.text === formatted

        if (commandOptions.check) {
          if (!matches) {
            io.error(`${loaded.filePath} is not canonically formatted`)
            io.setExitCode(1)
          } else {
            io.output(`${loaded.filePath} is canonically formatted`)
          }
          return
        }

        if (!matches) await writeDocumentFileAtomic(loaded.filePath, formatted)
        io.output(
          matches ? `${loaded.filePath} is already formatted` : `Formatted ${loaded.filePath}`
        )
      } catch (error) {
        fail(io, 'Format failed', error)
      }
    })

  program
    .command('migrate <filename>')
    .description('Migrate a supported legacy document to the canonical schema')
    .option('--to <schema-version>', 'Target schema version')
    .option('--write', 'Atomically replace the source document')
    .option(
      '--discard-history',
      'Acknowledge removal of legacy session events from canonical source files'
    )
    .action(
      async (
        filename: string,
        commandOptions: { discardHistory?: boolean; to?: string; write?: boolean }
      ) => {
        try {
          const loaded = await readDocumentJson(resolveFile(cwd, filename))
          const result = migrateDocument(loaded.value, {
            createdWith: runtimeVersion,
            discardHistory: commandOptions.discardHistory,
            targetVersion: commandOptions.to,
          })
          const serialized = serializeDocument(result.document)

          if (commandOptions.write) {
            await writeDocumentFileAtomic(loaded.filePath, serialized)
            io.output(
              result.changed
                ? `Migrated ${loaded.filePath} from ${result.from} to ${result.to}`
                : `${loaded.filePath} already uses schema ${result.to}`
            )
          } else {
            io.output(serialized.trimEnd())
          }
        } catch (error) {
          fail(io, 'Migration failed', error)
        }
      }
    )
}
