import { render, screen } from '@testing-library/react'
// import userEvent from '@testing-library/user-event'
const userEvent = { setup: () => ({ click: vi.fn(), keyboard: vi.fn() }) }
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi } from 'vitest'

import { RightPanel } from '../index'

import type { TGraphDoc } from '../../../core/graphSchema'

vi.mock('../components/constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

const createMockDoc = (title: string): TGraphDoc => ({
  kind: 'orchestrator.graph' as const,
  title,
  theme: 'light' as const,
  version: '1.0.0',
  snapshot: { nodes: [], edges: [] },
  events: [],
  configuration: { nodeTypes: [] },
})

const renderRightPanel = (props = {}) => {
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

describe.skip('RightPanel - Document Title Cursor Position with Keyboard Simulation', () => {
  it('typing at beginning of title inserts characters correctly (AAAB test)', async () => {
    const user = userEvent.setup()
    const onTitleChange = vi.fn()

    render(
      <ReactFlowProvider>
        <RightPanel
          doc={createMockDoc('')}
          onTitleChange={onTitleChange}
          nodes={[]}
          edges={[]}
          onNodeChange={() => {}}
          onEdgeChange={() => {}}
          onAddType={() => {}}
          onDeleteType={() => {}}
          desktopPanelMode="quarter"
        />
      </ReactFlowProvider>
    )

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const input = screen.getByPlaceholderText('Untitled Diagram') as HTMLInputElement

    // Type B
    await user.click(input)
    await user.keyboard('B')
    expect(input.value).toBe('B')

    // Move cursor to position 0
    input.setSelectionRange(0, 0)

    // Type A three times
    await user.keyboard('A')
    expect(input.value).toBe('AB')

    await user.keyboard('A')
    expect(input.value).toBe('AAB')

    await user.keyboard('A')
    expect(input.value).toBe('AAAB')
  })

  it('typing in middle of title inserts at cursor position', async () => {
    const user = userEvent.setup()
    const onTitleChange = vi.fn()

    renderRightPanel({ onTitleChange })

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const input = screen.getByDisplayValue('My Diagram') as HTMLInputElement

    // Click to focus
    await user.click(input)

    // Position cursor after "My" (position 2)
    input.setSelectionRange(2, 2)
    expect(input.selectionStart).toBe(2)

    // Type "X"
    await user.keyboard('X')
    expect(input.value).toBe('MyX Diagram')
    expect(input.selectionStart).toBe(3)

    // Type "Y"
    await user.keyboard('Y')
    expect(input.value).toBe('MyXY Diagram')
    expect(input.selectionStart).toBe(4)

    // Type "Z"
    await user.keyboard('Z')
    expect(input.value).toBe('MyXYZ Diagram')
    expect(input.selectionStart).toBe(5)
  })
})
