import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { createCliProgram } from '../program'
import { failure, success } from '../shared/application/result'

import type { CliIO } from '../io'
import type { MermaidRenderingUseCases, RenderMermaidPngRequest } from '../rendering'

interface CapturedIO extends CliIO {
  errors: string[]
  exitCodes: number[]
  outputs: string[]
}

function capturedIO(): CapturedIO {
  const io: CapturedIO = {
    errors: [],
    exitCodes: [],
    outputs: [],
    error: (message) => io.errors.push(message),
    output: (message) => io.outputs.push(message),
    setExitCode: (code) => io.exitCodes.push(code),
  }
  return io
}

async function run(request: {
  args: string[]
  execute: MermaidRenderingUseCases['renderMermaidPng']['execute']
}): Promise<CapturedIO> {
  const io = capturedIO()
  const program = createCliProgram({
    cwd: () => '/workspace',
    io,
    mermaidRenderingUseCases: { renderMermaidPng: { execute: request.execute } },
    runtimeDirectory: '/runtime',
    runtimeVersion: '0.2.0',
  })
  await program.parseAsync(['node', 'typograph', ...request.args])
  return io
}

describe('render mermaid command', () => {
  it('resolves defaults and reports ELK rendering metadata', async () => {
    const requests: RenderMermaidPngRequest[] = []
    const io = await run({
      args: ['render', 'mermaid', 'architecture.mmd'],
      execute: (request) => {
        requests.push(request)
        return Promise.resolve(
          success({
            bytes: 4096,
            height: 600,
            layoutEngine: 'elk',
            outputFile: request.outputFile,
            scale: request.scale,
            sourceFile: request.sourceFile,
            theme: request.theme,
            width: 1200,
          })
        )
      },
    })

    expect(requests).toEqual([
      {
        background: '#ffffff',
        browser: { kind: 'auto' },
        outputFile: path.resolve('/workspace/architecture.png'),
        scale: 2,
        sourceFile: path.resolve('/workspace/architecture.mmd'),
        theme: 'default',
      },
    ])
    expect(io.errors).toEqual([])
    expect(io.exitCodes).toEqual([])
    expect(io.outputs).toEqual(['Rendered /workspace/architecture.png (1200x600px, ELK layout)'])
  })

  it('prints actionable Mermaid diagnostics', async () => {
    const io = await run({
      args: ['render', 'mermaid', 'broken.mmd'],
      execute: (request) =>
        Promise.resolve(
          failure({
            code: 'mermaid-invalid',
            diagnostic: {
              code: 'parse-unexpected-token',
              column: 4,
              hint: 'Check the arrow.',
              i18n: {
                locale: 'en',
                messageKey: 'message',
                params: { column: 4, line: 2 },
                titleKey: 'title',
              },
              line: 2,
              message: 'Mermaid found invalid syntax.',
              rawMessage: 'Parse error on line 2',
              sourceExcerpt: '  1 | flowchart LR\n> 2 | A - B',
              title: 'Unexpected Mermaid token',
            },
            filePath: request.sourceFile,
            message: 'Mermaid found invalid syntax.',
          })
        ),
    })

    expect(io.exitCodes).toEqual([1])
    expect(io.errors).toEqual([
      'Mermaid rendering failed at /workspace/broken.mmd:2:4',
      'Unexpected Mermaid token: Mermaid found invalid syntax.',
      'Hint: Check the arrow.',
      '  1 | flowchart LR\n> 2 | A - B',
    ])
  })

  it('returns a stable machine-readable failure envelope', async () => {
    const io = await run({
      args: ['render', 'mermaid', 'missing.mmd', '--json'],
      execute: (request) =>
        Promise.resolve(
          failure({
            code: 'source-not-found',
            filePath: request.sourceFile,
            message: 'Source does not exist.',
          })
        ),
    })

    expect(io.errors).toEqual([])
    expect(io.exitCodes).toEqual([1])
    expect(JSON.parse(io.outputs[0])).toEqual({
      error: {
        code: 'source-not-found',
        filePath: '/workspace/missing.mmd',
        message: 'Source does not exist.',
      },
      ok: false,
    })
  })
})
