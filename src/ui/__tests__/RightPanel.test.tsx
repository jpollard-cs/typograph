import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { RightPanel } from '../RightPanel'
import { DEFAULT_DOC } from '../../core/graphSchema'

describe('RightPanel', () => {
    it('renders without crashing', () => {
        render(
            <RightPanel
                doc={DEFAULT_DOC}
                onTitleChange={() => { }}
                nodes={[]}
                edges={[]}
                onNodeChange={() => { }}
                onEdgeChange={() => { }}
                onAddType={() => { }}
                onDeleteType={() => { }}
            />
        )
        expect(screen.getByText('Document')).toBeInTheDocument()
        expect(screen.getByPlaceholderText('Untitled Diagram')).toBeInTheDocument()
    })

    it('shows empty state when no selection', () => {
        render(
            <RightPanel
                doc={DEFAULT_DOC}
                onTitleChange={() => { }}
                nodes={[]}
                edges={[]}
                onNodeChange={() => { }}
                onEdgeChange={() => { }}
                onAddType={() => { }}
                onDeleteType={() => { }}
            />
        )
        expect(screen.getByText(/Select a node or edge/i)).toBeInTheDocument()
    })

    it('opens Type Manager when button is clicked', () => {
        render(
            <RightPanel
                doc={DEFAULT_DOC}
                onTitleChange={() => { }}
                nodes={[]}
                edges={[]}
                onNodeChange={() => { }}
                onEdgeChange={() => { }}
                onAddType={() => { }}
                onDeleteType={() => { }}
            />
        )

        fireEvent.click(screen.getByRole('button', { name: 'Manage Node Types' }))
        expect(screen.getByRole('heading', { name: 'Manage Node Types' })).toBeInTheDocument()
    })
})
