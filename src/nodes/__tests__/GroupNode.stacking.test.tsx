import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { render } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, expect, it } from 'vitest'

import { GroupNode } from '../GroupNode'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('nested group edge-label stacking', () => {
  it('keeps the edge-label renderer above nested group z-indexes', () => {
    const css = readFileSync(join(rootDir, 'index.css'), 'utf8')
    const rendererBlock = css.match(
      /\.react-flow__edgelabel-renderer\s*\{[^}]*\}/
    )?.[0]

    expect(rendererBlock).toBeTruthy()
    expect(rendererBlock).toMatch(/z-index:\s*10000/)
  })

  it('does not force selected groups below edge labels via z-index override', () => {
    const css = readFileSync(join(rootDir, 'index.css'), 'utf8')
    const selectedBlock = css.match(
      /\.react-flow__node-group\.selected\s*\{[^}]*\}/
    )?.[0]

    expect(selectedBlock).toBeTruthy()
    expect(selectedBlock).not.toMatch(/z-index\s*:/)
  })
})

describe('GroupNode appearance defaults', () => {
  it('uses theme surface tokens for content fill instead of --node-bg', () => {
    const css = readFileSync(join(rootDir, 'nodes/styles/group-node.module.css'), 'utf8')
    const contentBlock = css.match(/\.content\s*\{[^}]*\}/)?.[0]

    expect(contentBlock).toBeTruthy()
    expect(contentBlock).toMatch(/--bg-subtle/)
    expect(contentBlock).not.toMatch(/--node-bg/)
    expect(contentBlock).not.toMatch(/#e3f2fd/)
  })

  it('applies selected and nested appearance classes', () => {
    const { container } = render(
      <ReactFlowProvider>
        <GroupNode
          id="g2"
          type="group"
          data={{ label: 'Nested', nestingDepth: 1 }}
          selected
          dragging={false}
          zIndex={1000}
          selectable
          deletable
          draggable
          isConnectable
          positionAbsoluteX={0}
          positionAbsoluteY={0}
        />
      </ReactFlowProvider>
    )

    const root = container.querySelector('[class*="group-node"]') as HTMLElement | null
    expect(root?.className).toMatch(/selected/)
    expect(root?.className).toMatch(/group-nested/)
  })
})
