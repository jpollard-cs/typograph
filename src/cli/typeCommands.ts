import * as path from 'node:path'

import { Command } from 'commander'

import { PROCESS_IO, errorMessage, type CliIO } from './io'
import { resolveProjectTypeSystem } from './projectTypeSystem'
import { registerTypeLifecycleCommands } from './typeLifecycleCommands'
import {
  getUserTypeSystemPaths,
  loadProfileFile,
  loadTypePackFile,
  type UserTypeSystemPaths,
} from './typeSystemFiles'
import {
  createTypeSystemLifecycleUseCases,
  type TypeSystemLifecycleUseCases,
} from './typeSystemLifecycle'

export type TypeCommandIO = CliIO

export interface TypeSystemCommandOptions {
  cwd?: () => string
  io?: TypeCommandIO
  lifecycle?: TypeSystemLifecycleUseCases
  userPaths?: UserTypeSystemPaths
}

export function registerTypeSystemCommands(
  program: Command,
  options: TypeSystemCommandOptions = {}
): void {
  const cwd = options.cwd ?? (() => process.cwd())
  const io = options.io ?? PROCESS_IO
  const lifecycle = options.lifecycle ?? createTypeSystemLifecycleUseCases()
  const userPaths = options.userPaths ?? getUserTypeSystemPaths()
  const types = program.command('types').description('Validate and resolve declarative type packs')

  types
    .command('validate <filename>')
    .description('Validate a data-only .typograph-types.json artifact')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, options: { json?: boolean }) => {
      try {
        const filePath = path.resolve(cwd(), filename)
        const loaded = await loadTypePackFile(filePath)
        const result = {
          id: loaded.artifact.id,
          integrity: loaded.integrity,
          source: loaded.source,
          typeCount: loaded.artifact.types.length,
          valid: true,
          version: loaded.artifact.version,
        }
        io.output(
          options.json
            ? JSON.stringify(result, null, 2)
            : `Valid type pack ${result.id}@${result.version} (${result.typeCount} types, ${result.integrity})`
        )
      } catch (error) {
        io.error(`Type pack validation failed: ${errorMessage(error)}`)
        io.setExitCode(1)
      }
    })

  types
    .command('resolve [directory]')
    .description('Resolve project type packs without fetching or executing code')
    .option('--frozen-lockfile', 'Require every artifact to match typograph.lock.json')
    .option('--no-user', 'Ignore explicitly installed user artifacts')
    .option('--json', 'Print machine-readable output')
    .action(
      async (
        directory: string | undefined,
        options: { frozenLockfile?: boolean; json?: boolean; user?: boolean }
      ) => {
        try {
          const result = await resolveProjectTypeSystem(path.resolve(cwd(), directory ?? '.'), {
            frozen: options.frozenLockfile,
            includeUserArtifacts: options.user,
            userPaths,
          })
          const output = {
            diagnostics: result.resolution.diagnostics,
            ok: result.resolution.ok,
            packs: result.resolution.packs.map(({ integrity, layer, pack, source }) => ({
              id: pack.id,
              integrity,
              layer,
              source,
              version: pack.version,
            })),
            profile: result.activeProfile?.artifact.id,
            types: result.resolution.types.map((type) => type.id),
          }

          if (options.json) {
            io.output(JSON.stringify(output, null, 2))
          } else if (output.ok) {
            io.output(`Resolved ${output.packs.length} type packs and ${output.types.length} types`)
            output.packs.forEach((pack) => {
              io.output(`- ${pack.id}@${pack.version} [${pack.layer}] ${pack.integrity}`)
            })
          } else {
            output.diagnostics.forEach((diagnostic) => {
              io.error(`${diagnostic.code}: ${diagnostic.message}`)
            })
          }

          if (!output.ok) io.setExitCode(1)
        } catch (error) {
          io.error(`Type resolution failed: ${errorMessage(error)}`)
          io.setExitCode(1)
        }
      }
    )

  const profiles = program.command('profiles').description('Validate declarative task profiles')
  profiles
    .command('validate <filename>')
    .description('Validate a data-only .typograph-profile.json artifact')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, options: { json?: boolean }) => {
      try {
        const filePath = path.resolve(cwd(), filename)
        const loaded = await loadProfileFile(filePath)
        const result = {
          id: loaded.artifact.id,
          integrity: loaded.integrity,
          suggestedPluginCount: loaded.artifact.suggestedPlugins?.length ?? 0,
          typePackCount: loaded.artifact.typePacks.length,
          valid: true,
          version: loaded.artifact.version,
        }
        io.output(
          options.json
            ? JSON.stringify(result, null, 2)
            : `Valid profile ${result.id}@${result.version} (${result.typePackCount} type packs, ${result.integrity})`
        )
      } catch (error) {
        io.error(`Profile validation failed: ${errorMessage(error)}`)
        io.setExitCode(1)
      }
    })

  registerTypeLifecycleCommands({ cwd, io, lifecycle, profiles, types, userPaths })
}
