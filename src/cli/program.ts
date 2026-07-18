import { Command } from 'commander'

import { registerDocumentCommands } from './documentCommands'
import { registerDocumentComparisonCommands } from './documentComparisonCommands'
import { PROCESS_IO, type CliIO } from './io'
import { registerPortableCommands } from './portableCommands'
import { registerRenderCommands } from './renderCommands'
import { registerServeCommands } from './serveCommands'
import { registerTypeSystemCommands } from './typeCommands'
import packageMetadata from '../../packages/cli/package.json'

import type { MermaidRenderingUseCases } from './rendering'

export interface CreateCliProgramOptions {
  cwd?: () => string
  io?: CliIO
  ejectDirectory?: string
  runtimeDirectory?: string
  runtimeVersion?: string
  browserLauncher?: (url: string) => Promise<void>
  mermaidRenderingUseCases?: MermaidRenderingUseCases
}

export function createCliProgram(options: CreateCliProgramOptions = {}): Command {
  const io = options.io ?? PROCESS_IO
  const runtimeVersion = options.runtimeVersion ?? packageMetadata.version
  const program = new Command()

  program
    .name('typograph')
    .description('Local-first tools for portable Typograph diagrams')
    .version(runtimeVersion)

  registerDocumentCommands(program, { cwd: options.cwd, io, runtimeVersion })
  registerDocumentComparisonCommands(program, { cwd: options.cwd, io, runtimeVersion })
  registerPortableCommands(program, io, {
    cwd: options.cwd,
    ejectDirectory: options.ejectDirectory,
    runtimeVersion,
  })
  registerRenderCommands(program, io, {
    cwd: options.cwd,
    runtimeDirectory: options.runtimeDirectory,
    useCases: options.mermaidRenderingUseCases,
  })
  registerServeCommands(program, io, {
    browserLauncher: options.browserLauncher,
    cwd: options.cwd,
    runtimeDirectory: options.runtimeDirectory,
    runtimeVersion,
  })
  registerTypeSystemCommands(program, { cwd: options.cwd, io })
  return program
}
