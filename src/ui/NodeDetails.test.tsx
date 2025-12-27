import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { BoxNode } from '../nodes/BoxNode'
import { NodeDetailsModal } from './NodeDetailsModal'
import { ReactFlowProvider } from '@xyflow/react'
import { useOverflow } from '../hooks/useOverflow'

// Mock mermaid
vi.mock('mermaid', () => ({
    default: {
        initialize: vi.fn(),
        render: vi.fn().mockResolvedValue({ svg: '<svg>mock diagram</svg>' })
    }
}))

// Mock react-markdown
vi.mock('react-markdown', () => ({
    default: ({ children }: { children: React.ReactNode }) => <div data-testid="markdown-content">{children}</div>
}))

// Mock useOverflow hook
vi.mock('../hooks/useOverflow', () => ({
    useOverflow: vi.fn()
}))

describe('Node Details', () => {
    describe('BoxNode', () => {
        const defaultProps = {
            id: 'node-1',
            data: {
                label: 'Test Node',
                kind: 'service',
                description: 'This is a test description',
                onOpenDetails: vi.fn()
            },
            selected: false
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

        it('shows Open Details button when content overflows', () => {
            vi.mocked(useOverflow).mockReturnValue(true)

            render(
                <ReactFlowProvider>
                    <BoxNode {...defaultProps} />
                </ReactFlowProvider>
            )

            // Expand
            fireEvent.click(screen.getByRole('button', { name: '' }))

            expect(screen.getByText('Open Details')).toBeInTheDocument()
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

            // Click open details
            fireEvent.click(screen.getByText('Open Details'))
            expect(defaultProps.data.onOpenDetails).toHaveBeenCalledWith('node-1')
        })
    })

    describe('NodeDetailsModal', () => {
        const defaultProps = {
            title: 'Test Title',
            content: '# Hello\n\nSome content',
            onClose: vi.fn()
        }

        it('renders title and content', () => {
            render(<NodeDetailsModal {...defaultProps} />)
            expect(screen.getByText('Test Title')).toBeInTheDocument()
            expect(screen.getByTestId('markdown-content')).toHaveTextContent('# Hello Some content')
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
    })
})
