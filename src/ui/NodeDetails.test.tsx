import { render, screen, fireEvent } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { NodeDetailsModal } from './NodeDetailsModal'
import { useOverflow } from '../hooks/useOverflow'
import { BoxNode } from '../nodes/BoxNode'
import { MAX_MARKDOWN_PREVIEW_CHARACTERS } from './markdown/previewPolicy'

// Mock mermaid
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: vi.fn().mockResolvedValue({ svg: '<svg>mock diagram</svg>' }),
  },
}))

// Mock react-markdown
vi.mock('react-markdown', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="markdown-content">{children}</div>
  ),
}))

// Mock useOverflow hook
vi.mock('../hooks/useOverflow', () => ({
  useOverflow: vi.fn(),
}))

describe('Node Details', () => {
  describe('BoxNode', () => {
    const defaultProps = {
      id: 'node-1',
      data: {
        label: 'Test Node',
        kind: 'service',
        description: 'This is a test description',
        onOpenDetails: vi.fn(),
      },
      selected: false,
    }

    beforeEach(() => {
      vi.mocked(useOverflow).mockReturnValue(false)
    })

    it('renders expand button when description is present', () => {
      render(
        <ReactFlowProvider>
          <BoxNode {...defaultProps} />
        </ReactFlowProvider>
      )
      expect(screen.getByRole('button', { name: '' })).toBeInTheDocument() // Chevron button
    })

    it('toggles preview when expand button is clicked', () => {
      render(
        <ReactFlowProvider>
          <BoxNode {...defaultProps} />
        </ReactFlowProvider>
      )

      const expandBtn = screen.getByRole('button', { name: '' }) // Chevron

      // Initially not visible
      expect(screen.queryByText('This is a test description')).not.toBeInTheDocument()

      // Click to expand
      fireEvent.click(expandBtn)
      expect(screen.getByText('This is a test description')).toBeInTheDocument()

      // Should not show "Open Details" when not overflowing (default mock)
      expect(screen.queryByText('Open Details')).not.toBeInTheDocument()

      // Click to collapse
      fireEvent.click(expandBtn)
      expect(screen.queryByText('This is a test description')).not.toBeInTheDocument()
    })

    it('shows the preview limit without rendering oversized node descriptions', () => {
      render(
        <ReactFlowProvider>
          <BoxNode
            {...defaultProps}
            data={{
              ...defaultProps.data,
              description: 'x'.repeat(MAX_MARKDOWN_PREVIEW_CHARACTERS + 1),
            }}
          />
        </ReactFlowProvider>
      )

      fireEvent.click(screen.getByRole('button', { name: '' }))

      expect(screen.getByRole('status')).toHaveTextContent('Preview unavailable for this document')
    })

    it('shows Open Details button when content overflows', () => {
      vi.mocked(useOverflow).mockReturnValue(true)

      render(
        <ReactFlowProvider>
          <BoxNode {...defaultProps} />
        </ReactFlowProvider>
      )

      // Expand
      fireEvent.click(screen.getByRole('button', { name: '' }))

      expect(
        document.querySelector('.open-details-btn, [class*="open-details-btn"]')
      ).toBeInTheDocument()
    })

    it('calls onOpenDetails when "Open Details" is clicked', () => {
      vi.mocked(useOverflow).mockReturnValue(true)

      render(
        <ReactFlowProvider>
          <BoxNode {...defaultProps} />
        </ReactFlowProvider>
      )

      // Expand first
      fireEvent.click(screen.getByRole('button', { name: '' }))

      // Click open details button (icon only, no text)
      const openDetailsBtn = document.querySelector(
        '.open-details-btn, [class*="open-details-btn"]'
      ) as HTMLElement
      fireEvent.click(openDetailsBtn)
      expect(defaultProps.data.onOpenDetails).toHaveBeenCalledWith('node-1')
    })
  })

  describe('NodeDetailsModal', () => {
    const defaultProps = {
      title: 'Test Title',
      content: '# Hello\n\nSome content',
      onClose: vi.fn(),
    }

    beforeEach(() => {
      defaultProps.onClose.mockClear()
    })

    it('renders title and content', () => {
      render(<NodeDetailsModal {...defaultProps} />)
      expect(screen.getByText('Test Title')).toBeInTheDocument()
      expect(screen.getByTestId('markdown-content')).toHaveTextContent('# Hello Some content')
    })

    it('shows the preview limit instead of rendering oversized modal content', () => {
      render(
        <NodeDetailsModal
          {...defaultProps}
          content={'x'.repeat(MAX_MARKDOWN_PREVIEW_CHARACTERS + 1)}
        />
      )

      expect(screen.getByRole('status')).toHaveTextContent('Preview unavailable for this document')
      expect(screen.queryByTestId('markdown-content')).not.toBeInTheDocument()
    })

    it('calls onClose when close button is clicked', () => {
      render(<NodeDetailsModal {...defaultProps} />)
      fireEvent.click(screen.getByTitle('Close'))
      expect(defaultProps.onClose).toHaveBeenCalled()
    })

    it('calls onClose when overlay is clicked', () => {
      render(<NodeDetailsModal {...defaultProps} />)
      // The overlay is the outer div
      const overlay = screen.getByText('Test Title').closest('.modal-overlay')
      fireEvent.click(overlay!)
      expect(defaultProps.onClose).toHaveBeenCalled()
    })

    it('does not close when escape is pressed while mermaid fullscreen is active', () => {
      document.body.setAttribute('data-mermaid-fullscreen-open', 'true')
      render(<NodeDetailsModal {...defaultProps} />)
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(defaultProps.onClose).not.toHaveBeenCalled()
      document.body.removeAttribute('data-mermaid-fullscreen-open')
    })
  })
})
