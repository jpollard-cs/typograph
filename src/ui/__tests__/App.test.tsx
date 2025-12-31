import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, waitForElementToBeRemoved } from '@testing-library/react'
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

    const waitForLoad = async () => {
        await waitForElementToBeRemoved(() => screen.queryByText('Loading Diagram...'))
    }

    it('renders the app structure', async () => {
        render(<App />)
        await waitForLoad()
        expect(screen.getByText('File')).toBeInTheDocument()
        expect(screen.getByText('Edit')).toBeInTheDocument()
        expect(screen.getByText('View')).toBeInTheDocument()
        expect(screen.getByText('Insert')).toBeInTheDocument()
    })

    it('starts with default document', async () => {
        render(<App />)
        await waitForLoad()
        // Check for title input in RightPanel - now loads demo doc
        const titleInput = screen.getByPlaceholderText('Untitled Diagram') as HTMLInputElement
        expect(titleInput.value).toBe('AI Agent Orchestration Demo')
    })

    it('opens insert menu and adds a node', async () => {
        render(<App />)
        await waitForLoad()

        // Wait for demo nodes to load (async layout)
        const initialNodes = await screen.findAllByTestId('node')
        const initialCount = initialNodes.length

        // Open Insert menu
        fireEvent.mouseEnter(screen.getByText('Insert'))

        // Check if node types are listed
        const serviceBtn = await screen.findByText('Service')
        expect(serviceBtn).toBeInTheDocument()

        // Click to add node
        fireEvent.click(serviceBtn)

        // Verify a new node is added
        await waitFor(() => {
            const nodes = screen.getAllByTestId('node')
            expect(nodes.length).toBe(initialCount + 1)
        })
    })

    it('shows unsaved changes indicator', async () => {
        render(<App />)
        await waitForLoad()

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
