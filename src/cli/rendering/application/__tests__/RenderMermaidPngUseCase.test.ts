import { describe, expect, it } from 'vitest'

import { failure, success } from '../../../shared/application/result'
import { RenderMermaidPngUseCase } from '../RenderMermaidPngUseCase'

import type { RenderMermaidPngRequest } from '../../domain/mermaidPng'
import type { MermaidPngRepository, MermaidPngRenderer, MermaidSourceReader } from '../ports'

const REQUEST: RenderMermaidPngRequest = {
  background: '#ffffff',
  browser: { kind: 'auto' },
  outputFile: '/workspace/diagram.png',
  scale: 2,
  sourceFile: '/workspace/diagram.mmd',
  theme: 'default',
}

function resolved<Value>(value: Value): Promise<Value> {
  return Promise.resolve(value)
}

describe('RenderMermaidPngUseCase', () => {
  it('reads, renders, and creates the PNG in order', async () => {
    const calls: string[] = []
    const sources: MermaidSourceReader = {
      read: () => {
        calls.push('read')
        return resolved(success({ filePath: REQUEST.sourceFile, text: 'flowchart LR\nA --> B' }))
      },
    }
    const renderer: MermaidPngRenderer = {
      render: ({ source }) => {
        calls.push(`render:${source.text}`)
        return resolved(
          success({
            bytes: Uint8Array.from([1, 2, 3]),
            height: 240,
            layoutEngine: 'elk',
            width: 480,
          })
        )
      },
    }
    const images: MermaidPngRepository = {
      checkCanCreate: ({ filePath }) => {
        calls.push('check-output')
        return resolved(success({ filePath }))
      },
      create: ({ bytes, filePath }) => {
        calls.push(`create:${bytes.byteLength}`)
        return resolved(success({ filePath }))
      },
    }

    const outcome = await new RenderMermaidPngUseCase({ images, renderer, sources }).execute(
      REQUEST
    )

    expect(outcome).toEqual(
      success({
        bytes: 3,
        height: 240,
        layoutEngine: 'elk',
        outputFile: REQUEST.outputFile,
        scale: 2,
        sourceFile: REQUEST.sourceFile,
        theme: 'default',
        width: 480,
      })
    )
    expect(calls).toEqual(['read', 'check-output', 'render:flowchart LR\nA --> B', 'create:3'])
  })

  it('does not render or create output when reading fails', async () => {
    let renderCalled = false
    let createCalled = false
    const sources: MermaidSourceReader = {
      read: () =>
        resolved(
          failure({
            code: 'source-not-found',
            filePath: REQUEST.sourceFile,
            message: 'missing',
          })
        ),
    }
    const renderer: MermaidPngRenderer = {
      render: () => {
        renderCalled = true
        return resolved(failure({ code: 'rasterization-failed', message: 'unexpected' }))
      },
    }
    const images: MermaidPngRepository = {
      checkCanCreate: ({ filePath }) => resolved(success({ filePath })),
      create: () => {
        createCalled = true
        return resolved(
          failure({
            code: 'output-not-writable',
            filePath: REQUEST.outputFile,
            message: 'unexpected',
          })
        )
      },
    }

    const outcome = await new RenderMermaidPngUseCase({ images, renderer, sources }).execute(
      REQUEST
    )

    expect(outcome).toEqual(
      failure({ code: 'source-not-found', filePath: REQUEST.sourceFile, message: 'missing' })
    )
    expect(renderCalled).toBe(false)
    expect(createCalled).toBe(false)
  })

  it('does not create output when rendering fails', async () => {
    let createCalled = false
    const sources: MermaidSourceReader = {
      read: () => resolved(success({ filePath: REQUEST.sourceFile, text: 'not mermaid' })),
    }
    const renderer: MermaidPngRenderer = {
      render: () => resolved(failure({ code: 'render-timeout', message: 'timed out' })),
    }
    const images: MermaidPngRepository = {
      checkCanCreate: ({ filePath }) => resolved(success({ filePath })),
      create: () => {
        createCalled = true
        return resolved(success({ filePath: REQUEST.outputFile }))
      },
    }

    const outcome = await new RenderMermaidPngUseCase({ images, renderer, sources }).execute(
      REQUEST
    )

    expect(outcome).toEqual(failure({ code: 'render-timeout', message: 'timed out' }))
    expect(createCalled).toBe(false)
  })

  it('does not start the renderer when output already exists', async () => {
    let renderCalled = false
    const sources: MermaidSourceReader = {
      read: () =>
        resolved(success({ filePath: REQUEST.sourceFile, text: 'flowchart LR\nA --> B' })),
    }
    const renderer: MermaidPngRenderer = {
      render: () => {
        renderCalled = true
        return resolved(failure({ code: 'rasterization-failed', message: 'unexpected' }))
      },
    }
    const images: MermaidPngRepository = {
      checkCanCreate: ({ filePath }) =>
        resolved(failure({ code: 'output-exists', filePath, message: 'already exists' })),
      create: ({ filePath }) => resolved(success({ filePath })),
    }

    const outcome = await new RenderMermaidPngUseCase({ images, renderer, sources }).execute(
      REQUEST
    )

    expect(outcome).toEqual(
      failure({ code: 'output-exists', filePath: REQUEST.outputFile, message: 'already exists' })
    )
    expect(renderCalled).toBe(false)
  })
})
