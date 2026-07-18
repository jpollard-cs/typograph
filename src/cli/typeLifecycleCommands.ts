import * as path from 'node:path'

import { errorMessage, type CliIO } from './io'

import type { UserTypeSystemPaths } from './typeSystemFiles'
import type { TypeSystemLifecycleUseCases } from './typeSystemLifecycle'
import type { Command } from 'commander'

interface BasicUseCaseFailure {
  readonly code: string
  readonly message: string
}

interface FileUseCaseFailure extends BasicUseCaseFailure {
  readonly filePath: string
}

interface DiagnosticUseCaseFailure extends BasicUseCaseFailure {
  readonly diagnostics: readonly { readonly code: string; readonly message: string }[]
}

type UseCaseFailure = BasicUseCaseFailure | FileUseCaseFailure | DiagnosticUseCaseFailure

function hasStringProperty<Key extends string>(
  value: object,
  key: Key
): value is Record<Key, string> {
  return key in value && typeof (value as Record<Key, unknown>)[key] === 'string'
}

function failureDetails(error: unknown): UseCaseFailure {
  if (error instanceof Error && hasStringProperty(error, 'code')) {
    const failure = { code: error.code, message: error.message }
    if (hasStringProperty(error, 'filePath')) {
      return { ...failure, filePath: error.filePath }
    }
    return failure
  }
  return { code: 'unexpected-failure', message: errorMessage(error) }
}

function reportFailure(
  io: CliIO,
  failure: UseCaseFailure,
  options: { asJson: boolean; prefix: string }
): void {
  if (options.asJson) {
    io.output(JSON.stringify({ error: failure, ok: false }, null, 2))
  } else {
    io.error(`${options.prefix}: ${failure.message}`)
    if ('diagnostics' in failure) {
      failure.diagnostics.forEach((diagnostic) => {
        io.error(`- ${diagnostic.code}: ${diagnostic.message}`)
      })
    }
  }
  io.setExitCode(1)
}

export function registerTypeLifecycleCommands(request: {
  cwd: () => string
  io: CliIO
  lifecycle: TypeSystemLifecycleUseCases
  profiles: Command
  types: Command
  userPaths: UserTypeSystemPaths
}): void {
  const lock = request.types
    .command('lock')
    .description('Create or refresh the project type-system lock')

  lock
    .command('create [directory]')
    .description('Create typograph.lock.json; fail if one already exists')
    .option('--no-user', 'Resolve without user-installed artifacts')
    .option('--json', 'Print machine-readable output')
    .action(
      async (directory: string | undefined, commandOptions: { json?: boolean; user?: boolean }) => {
        const asJson = commandOptions.json === true
        try {
          const outcome = await request.lifecycle.createProjectLock.execute({
            includeUserArtifacts: commandOptions.user !== false,
            startDirectory: path.resolve(request.cwd(), directory ?? '.'),
            userPaths: request.userPaths,
          })
          if (!outcome.ok) {
            reportFailure(request.io, outcome.error, {
              asJson,
              prefix: 'Lock creation failed',
            })
            return
          }

          const result = { action: 'created', ok: true, ...outcome.value }
          request.io.output(
            asJson
              ? JSON.stringify(result, null, 2)
              : `Created ${result.filePath} with ${result.typePackCount} type packs and ${result.profileCount} profiles`
          )
        } catch (error) {
          reportFailure(request.io, failureDetails(error), {
            asJson,
            prefix: 'Lock creation failed',
          })
        }
      }
    )

  lock
    .command('refresh [directory]')
    .description('Refresh an existing typograph.lock.json from current artifacts')
    .option('--no-user', 'Resolve without user-installed artifacts')
    .option('--json', 'Print machine-readable output')
    .action(
      async (directory: string | undefined, commandOptions: { json?: boolean; user?: boolean }) => {
        const asJson = commandOptions.json === true
        try {
          const outcome = await request.lifecycle.refreshProjectLock.execute({
            includeUserArtifacts: commandOptions.user !== false,
            startDirectory: path.resolve(request.cwd(), directory ?? '.'),
            userPaths: request.userPaths,
          })
          if (!outcome.ok) {
            reportFailure(request.io, outcome.error, {
              asJson,
              prefix: 'Lock refresh failed',
            })
            return
          }

          const result = { action: 'refreshed', ok: true, ...outcome.value }
          request.io.output(
            asJson
              ? JSON.stringify(result, null, 2)
              : result.changed
                ? `Refreshed ${result.filePath} with ${result.typePackCount} type packs and ${result.profileCount} profiles`
                : `${result.filePath} is already current`
          )
        } catch (error) {
          reportFailure(request.io, failureDetails(error), {
            asJson,
            prefix: 'Lock refresh failed',
          })
        }
      }
    )

  request.types
    .command('install <filename>')
    .description('Install one validated data-only type pack into user scope')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, commandOptions: { json?: boolean }) => {
      const asJson = commandOptions.json === true
      try {
        const outcome = await request.lifecycle.installTypePack.execute({
          sourceFile: path.resolve(request.cwd(), filename),
          userPaths: request.userPaths,
        })
        if (!outcome.ok) {
          reportFailure(request.io, outcome.error, {
            asJson,
            prefix: 'Type pack installation failed',
          })
          return
        }

        const result = { action: 'installed', kind: 'type-pack', ok: true, ...outcome.value }
        request.io.output(
          asJson
            ? JSON.stringify(result, null, 2)
            : `Installed ${result.id}@${result.version} to ${result.filePath} (${result.integrity})`
        )
      } catch (error) {
        reportFailure(request.io, failureDetails(error), {
          asJson,
          prefix: 'Type pack installation failed',
        })
      }
    })

  request.profiles
    .command('install <filename>')
    .description('Install one validated data-only task profile into user scope')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, commandOptions: { json?: boolean }) => {
      const asJson = commandOptions.json === true
      try {
        const outcome = await request.lifecycle.installProfile.execute({
          sourceFile: path.resolve(request.cwd(), filename),
          userPaths: request.userPaths,
        })
        if (!outcome.ok) {
          reportFailure(request.io, outcome.error, {
            asJson,
            prefix: 'Profile installation failed',
          })
          return
        }

        const result = { action: 'installed', kind: 'profile', ok: true, ...outcome.value }
        request.io.output(
          asJson
            ? JSON.stringify(result, null, 2)
            : `Installed ${result.id}@${result.version} to ${result.filePath} (${result.integrity})`
        )
      } catch (error) {
        reportFailure(request.io, failureDetails(error), {
          asJson,
          prefix: 'Profile installation failed',
        })
      }
    })
}
