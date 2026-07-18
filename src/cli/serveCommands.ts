import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { Command, InvalidArgumentError } from 'commander'

import { launchBrowser } from './browserLauncher'
import { errorMessage, type CliIO } from './io'
import { startLocalRuntimeServer, type LocalRuntimeServer } from './localServer'

export interface ServeCommandDependencies {
  browserLauncher?: (url: string) => Promise<void>
  cwd?: () => string
  runtimeDirectory?: string
  runtimeVersion: string
}

interface ServeOptions {
  open: boolean
  port?: number
  readonly?: boolean
}

function parsePort(value: string): number {
  const port = Number(value)
  if (!Number.isSafeInteger(port) || port < 0 || port > 65_535) {
    throw new InvalidArgumentError('Port must be an integer from 0 to 65535')
  }
  return port
}

function packagedRuntimeDirectory(): string {
  return fileURLToPath(new URL('../runtime/', import.meta.url))
}

async function waitForShutdown(localServer: LocalRuntimeServer): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let stopping = false
    const cleanup = () => {
      process.off('SIGINT', stop)
      process.off('SIGTERM', stop)
      localServer.server.off('error', handleServerError)
    }
    const stop = () => {
      if (stopping) return
      stopping = true
      void localServer.close().then(
        () => {
          cleanup()
          resolve()
        },
        (error: unknown) => {
          cleanup()
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      )
    }
    const handleServerError = (error: Error) => {
      cleanup()
      reject(error)
    }

    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    localServer.server.once('error', handleServerError)
  })
}

async function serveDocument(
  file: string,
  readonly: boolean,
  options: ServeOptions,
  io: CliIO,
  dependencies: ServeCommandDependencies
): Promise<void> {
  const cwd = dependencies.cwd?.() ?? process.cwd()
  const localServer = await startLocalRuntimeServer({
    documentPath: path.resolve(cwd, file),
    port: options.port,
    readonly,
    runtimeDirectory: dependencies.runtimeDirectory ?? packagedRuntimeDirectory(),
    runtimeVersion: dependencies.runtimeVersion,
  })

  const mode = readonly ? 'viewer' : 'editor'
  io.output(`Typograph ${mode}: ${localServer.url}`)
  io.output(`Document: ${localServer.documentPath}`)
  io.output('Press Ctrl+C to stop.')

  if (options.open) {
    try {
      await (dependencies.browserLauncher ?? launchBrowser)(localServer.url)
    } catch (error) {
      io.error(`Unable to open a browser automatically: ${errorMessage(error)}`)
    }
  }

  await waitForShutdown(localServer)
}

export function registerServeCommands(
  program: Command,
  io: CliIO,
  dependencies: ServeCommandDependencies
): void {
  program
    .command('open')
    .description("Open a document in this CLI version's local browser editor")
    .argument('<file>', 'Typograph JSON document')
    .option('--readonly', 'Open the read-only viewer instead of the editor')
    .option('--no-open', 'Print the local URL without launching a browser')
    .option(
      '--port <port>',
      'Use a specific loopback port (0 chooses an available port)',
      parsePort
    )
    .action(async (file: string, options: ServeOptions) => {
      await serveDocument(file, options.readonly === true, options, io, dependencies)
    })

  program
    .command('view')
    .description("View a document with this CLI version's read-only browser runtime")
    .argument('<file>', 'Typograph JSON document')
    .option('--no-open', 'Print the local URL without launching a browser')
    .option(
      '--port <port>',
      'Use a specific loopback port (0 chooses an available port)',
      parsePort
    )
    .action(async (file: string, options: ServeOptions) => {
      await serveDocument(file, true, options, io, dependencies)
    })
}
