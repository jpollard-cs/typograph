import { render, screen, fireEvent } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect } from 'vitest'

import { DEFAULT_DOC } from '../../core/graphSchema'
import { RightPanel } from '../RightPanel'

const renderRightPanel = (props = {}) => {
  return render(
    <ReactFlowProvider>
      <RightPanel
        doc={DEFAULT_DOC}
        onTitleChange={() => {}}
        nodes={[]}
        edges={[]}
        onNodeChange={() => {}}
        onEdgeChange={() => {}}
        onAddType={() => {}}
        onDeleteType={() => {}}
        {...props}
      />
    </ReactFlowProvider>
  )
}

describe('RightPanel', () => {
  it('renders without crashing', () => {
    renderRightPanel()
    expect(screen.getByText('Document')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Untitled Diagram')).toBeInTheDocument()
  })

  it('shows empty state when no selection', () => {
    renderRightPanel()
    expect(screen.getByText(/Select a node or edge/i)).toBeInTheDocument()
  })

  it('opens Type Manager when button is clicked', () => {
    renderRightPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Manage Node Types' }))
    expect(screen.getByRole('heading', { name: 'Manage Node Types' })).toBeInTheDocument()
  })

  it('shows description focus toggle only in preview mode', () => {
    const originalInnerWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1400 })

    renderRightPanel({ desktopPanelMode: 'preview' })

    expect(
      screen.getByRole('button', { name: /enter description focus mode/i })
    ).toBeInTheDocument()

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth })
  })
})
