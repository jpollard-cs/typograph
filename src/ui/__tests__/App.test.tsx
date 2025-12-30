import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import App from '../App'

// Mock React Flow to avoid canvas issues in JSDOM
vi.mock('@xyflow/react', async () => {
    const actual = await vi.importActual('@xyflow/react')
    return {
        ...actual,
        ReactFlow: ({ children, nodes, onNodesChange }: any) => (
            <div data-testid="react-flow">
                {nodes.map((n: any) => (
                    <div key={n.id} data-testid="node">{n.data.label}</div>
                ))}
                {children}
            </div>
        ),
        Background: () => <div>Background</div>,
        Controls: () => <div>Controls</div>,
        MiniMap: () => <div>MiniMap</div>,
        ReactFlowProvider: ({ children }: any) => <div>{children}</div>,
        useNodesState: (initial: any) => {
            const [nodes, setNodes] = (actual as any).useNodesState(initial)
            return [nodes, setNodes, vi.fn()] // Mock onNodesChange
        },
        useEdgesState: (initial: any) => {
            const [edges, setEdges] = (actual as any).useEdgesState(initial)
            return [edges, setEdges, vi.fn()] // Mock onEdgesChange
        },
        useReactFlow: () => ({
            fitView: vi.fn(),
            zoomTo: vi.fn(),
            screenToFlowPosition: (pos: { x: number, y: number }) => pos,
            getNodes: vi.fn().mockReturnValue([]),
        })
    }
})

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
    observe() { }
    unobserve() { }
    disconnect() { }
}

describe('App Integration', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
    })

    it('renders the app structure', () => {
        render(<App />)
        expect(screen.getByText('File')).toBeInTheDocument()
        expect(screen.getByText('Edit')).toBeInTheDocument()
        expect(screen.getByText('View')).toBeInTheDocument()
        expect(screen.getByText('Insert')).toBeInTheDocument()
    })

    it('starts with default document', () => {
        render(<App />)
        // Check for title input in RightPanel
        const titleInput = screen.getByPlaceholderText('Untitled Diagram') as HTMLInputElement
        expect(titleInput.value).toBe('AI Agent Orchestration Demo')
    })

    it('opens insert menu and adds a node', async () => {
        render(<App />)

        // Open Insert menu
        fireEvent.mouseEnter(screen.getByText('Insert'))

        // Check if node types are listed
        const serviceBtn = await screen.findByText('Service')
        expect(serviceBtn).toBeInTheDocument()

        // Click to add node
        fireEvent.click(serviceBtn)

        // Verify node is added (mocked ReactFlow renders nodes as divs with data-testid="node")
        await waitFor(() => {
            const nodes = screen.getAllByTestId('node')
            const serviceNode = nodes.find(n => n.textContent === 'Service')
            expect(serviceNode).toBeInTheDocument()
        })
    })

    it('shows unsaved changes indicator', async () => {
        render(<App />)

        // Add a node to trigger a change
        fireEvent.mouseEnter(screen.getByText('Insert'))
        fireEvent.click(await screen.findByText('Service'))

        // Open File menu to check export button
        fireEvent.mouseEnter(screen.getByText('File'))

        await waitFor(() => {
            const exportBtn = screen.getByText(/Export JSON/)
            expect(exportBtn).toHaveTextContent('Export JSON (1*)')
        })
    })
})
