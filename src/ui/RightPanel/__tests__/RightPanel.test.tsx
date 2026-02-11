import { render, screen } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import * as React from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { RightPanel } from '../index'

import type { TGraphDoc } from '../../../core/graphSchema'

const createMockDoc = (title: string): TGraphDoc => ({
  kind: 'orchestrator.graph' as const,
  title,
  theme: 'light' as const,
  version: '1.0.0',
  snapshot: { nodes: [], edges: [] },
  events: [],
  configuration: { nodeTypes: [] },
})

function renderRightPanel(props: Partial<React.ComponentProps<typeof RightPanel>> = {}) {
  return render(
    <ReactFlowProvider>
      <RightPanel
        doc={createMockDoc('My Diagram')}
        onTitleChange={() => {}}
        nodes={[]}
        edges={[]}
        onNodeChange={() => {}}
        onEdgeChange={() => {}}
        onAddType={() => {}}
        onDeleteType={() => {}}
        desktopPanelMode="quarter"
        {...props}
      />
    </ReactFlowProvider>
  )
}

describe('RightPanel desktop sizing', () => {
  const originalInnerWidth = window.innerWidth

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: originalInnerWidth,
    })
  })

  it('uses quarter width in desktop quarter mode', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1200,
    })

    const { container } = renderRightPanel({ desktopPanelMode: 'quarter' })
    const panel = container.querySelector('.app-right-panel') as HTMLDivElement

    expect(panel).not.toBeNull()
    expect(panel.style.width).toBe('300px')
  })

  it('keeps the document panel usable in quarter mode', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 1200,
    })

    const { container } = renderRightPanel({ desktopPanelMode: 'quarter' })
    const panel = container.querySelector('.app-right-panel') as HTMLDivElement
    const titleInput = screen.getByDisplayValue('My Diagram')

    expect(panel).not.toBeNull()
    expect(panel.style.width).toBe('300px')
    expect(screen.getByText('Document')).toBeInTheDocument()
    expect(titleInput).toBeInTheDocument()
  })
})
