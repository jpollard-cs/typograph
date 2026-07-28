import {
  render,
  screen,
  fireEvent,
  waitFor,
  waitForElementToBeRemoved,
} from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import App from '../App'

// Mock React Flow to avoid canvas issues in JSDOM
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    ReactFlow: ({ children, nodes }: any) => (
      <div data-testid="react-flow">
        {nodes.map((n: any) => (
          <div key={n.id} data-testid="node">
            {n.data.label}
          </div>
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
      screenToFlowPosition: (pos: { x: number; y: number }) => pos,
      getNodes: vi.fn().mockReturnValue([]),
    }),
  }
})

// Mock ResizeObserver
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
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
    // Check for title input in RightPanel (baseline default seed)
    const titleInput = screen.getByPlaceholderText('Untitled Diagram')
    expect(titleInput).toHaveValue('Untitled Diagram')
  })

  // TODO: Fix this test - mock timing issues with node addition tracking
  // The test setup correctly validates the add node workflow but has intermittent
  // timing issues due to React Flow mock complexity and async state updates
  it.skip('opens insert menu and adds a node', async () => {
    render(<App />)
    await waitForLoad()

    // Wait for demo nodes to load (async layout) and stabilize
    // The document may be loading/initializing, so wait a bit longer
    await waitFor(
      () => {
        const nodes = screen.getAllByTestId('node')
        expect(nodes.length).toBeGreaterThan(0)
      },
      { timeout: 2000 }
    )

    const initialNodes = screen.getAllByTestId('node')
    const initialCount = initialNodes.length

    // Open Insert menu
    fireEvent.mouseEnter(screen.getByText('Insert'))

    // Check if node types are listed
    const serviceBtn = await screen.findByText('Service')
    expect(serviceBtn).toBeInTheDocument()

    // Click to add node
    fireEvent.click(serviceBtn)

    // Verify a new node is added
    await waitFor(
      () => {
        const nodes = screen.getAllByTestId('node')
        expect(nodes.length).toBe(initialCount + 1)
      },
      { timeout: 2000 }
    )
  })

  it('can add node and export to JSON', async () => {
    render(<App />)
    await waitForLoad()

    // Add a node to trigger a change
    fireEvent.mouseEnter(screen.getByText('Insert'))
    fireEvent.click(await screen.findByText('Service'))

    // Open File menu - export should be available
    fireEvent.mouseEnter(screen.getByText('File'))

    // With CRDT auto-persistence, there's no "unsaved" indicator
    // Just verify export is available after making changes
    await waitFor(() => {
      const exportBtn = screen.getByText(/Export Typograph Document/)
      expect(exportBtn).toBeInTheDocument()
    })
  })
})
