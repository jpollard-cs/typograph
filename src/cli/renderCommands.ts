import path from 'node:path'

import { InvalidArgumentError, Option, type Command } from 'commander'

import { errorMessage, type CliIO } from './io'
import {
  createMermaidRenderingUseCases,
  MERMAID_PNG_SCALE_MAX,
  MERMAID_PNG_SCALE_MIN,
  MERMAID_PNG_THEMES,
  type MermaidPngBackground,
  type MermaidRenderingUseCases,
  type RenderMermaidPngFailure,
  type TMermaidTheme,
} from './rendering'
import { packagedRuntimeDirectory } from './runtimeAssets'

interface RenderCommandOptions {
  background: MermaidPngBackground
  browser?: string
  json?: boolean
  output?: string
  scale: number
  theme: TMermaidTheme
}

function parseScale(value: string): number {
  const parsed = Number(value)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MERMAID_PNG_SCALE_MIN ||
    parsed > MERMAID_PNG_SCALE_MAX
  ) {
    throw new InvalidArgumentError(
      `Scale must be an integer from ${MERMAID_PNG_SCALE_MIN} to ${MERMAID_PNG_SCALE_MAX}.`
    )
  }
  return parsed
}

function parseBackground(value: string): MermaidPngBackground {
  const normalized = value.toLowerCase()
  if (normalized === 'white') return '#ffffff'
  if (normalized === 'black') return '#000000'
  if (normalized === 'transparent') return normalized
  if (/^#[0-9a-f]{6}$/.test(normalized)) return normalized as MermaidPngBackground
  throw new InvalidArgumentError('Background must be white, black, transparent, or #RRGGBB.')
}

function defaultPngFile(sourceFile: string): string {
  const parsed = path.parse(sourceFile)
  return path.join(parsed.dir, `${parsed.name}.png`)
}

function reportFailure(io: CliIO, error: RenderMermaidPngFailure, asJson: boolean): void {
  if (asJson) {
    io.output(JSON.stringify({ error, ok: false }, null, 2))
    io.setExitCode(1)
    return
  }

  if (error.code === 'mermaid-invalid') {
    const location = [error.filePath, error.diagnostic.line, error.diagnostic.column]
      .filter((value) => value !== undefined)
      .join(':')
    io.error(`Mermaid rendering failed at ${location}`)
    io.error(`${error.diagnostic.title}: ${error.diagnostic.message}`)
    if (error.diagnostic.hint) io.error(`Hint: ${error.diagnostic.hint}`)
    if (error.diagnostic.sourceExcerpt) io.error(error.diagnostic.sourceExcerpt)
  } else {
    io.error(`Mermaid rendering failed: ${error.message}`)
  }
  io.setExitCode(1)
}

export function registerRenderCommands(
  program: Command,
  io: CliIO,
  options: {
    cwd?: () => string
    env?: NodeJS.ProcessEnv
    platform?: NodeJS.Platform
    runtimeDirectory?: string
    useCases?: MermaidRenderingUseCases
  }
): void {
  const cwd = options.cwd ?? (() => process.cwd())
  const render = program.command('render').description('Render portable image assets')

  render
    .command('mermaid <file>')
    .description('Render Mermaid source to PNG with packaged Mermaid and ELK support')
    .option('-o, --output <file>', 'Output PNG path; defaults beside the source file')
    .addOption(
      new Option('--theme <theme>', 'Mermaid visual theme')
        .choices([...MERMAID_PNG_THEMES])
        .default('default')
    )
    .option(
      '--background <color>',
      'white, black, transparent, or #RRGGBB',
      parseBackground,
      '#ffffff'
    )
    .option('--scale <factor>', 'PNG pixel scale from 1 to 4', parseScale, 2)
    .option('--browser <path>', 'Chromium-based browser executable')
    .option('--json', 'Print machine-readable output')
    .action(async (filename: string, commandOptions: RenderCommandOptions) => {
      const useCases =
        options.useCases ??
        createMermaidRenderingUseCases({
          env: options.env ?? process.env,
          platform: options.platform ?? process.platform,
          runtimeDirectory: options.runtimeDirectory ?? packagedRuntimeDirectory(),
        })
      const asJson = commandOptions.json === true
      const sourceFile = path.resolve(cwd(), filename)
      const outputFile = path.resolve(cwd(), commandOptions.output ?? defaultPngFile(sourceFile))
      try {
        const outcome = await useCases.renderMermaidPng.execute({
          background: commandOptions.background,
          browser: commandOptions.browser
            ? { kind: 'explicit', filePath: path.resolve(cwd(), commandOptions.browser) }
            : { kind: 'auto' },
          outputFile,
          scale: commandOptions.scale,
          sourceFile,
          theme: commandOptions.theme,
        })
        if (!outcome.ok) {
          reportFailure(io, outcome.error, asJson)
          return
        }

        const result = {
          action: 'rendered',
          format: 'png',
          kind: 'mermaid',
          ok: true,
          ...outcome.value,
        }
        io.output(
          asJson
            ? JSON.stringify(result, null, 2)
            : `Rendered ${result.outputFile} (${result.width}x${result.height}px, ${result.layoutEngine.toUpperCase()} layout)`
        )
      } catch (error) {
        reportFailure(
          io,
          {
            code: 'rasterization-failed',
            message: `Unexpected renderer failure: ${errorMessage(error)}`,
          },
          asJson
        )
      }
    })
}
