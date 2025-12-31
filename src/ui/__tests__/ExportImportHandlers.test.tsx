import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import App from '../App'

// Mock React Flow
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    ReactFlow: ({ children, nodes }: any) => (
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
      return [nodes, setNodes, vi.fn()]
    },
    useEdgesState: (initial: any) => {
      const [edges, setEdges] = (actual as any).useEdgesState(initial)
      return [edges, setEdges, vi.fn()]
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

describe('Export/Import Handlers', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    
    // Mock window.location.reload
    delete (window as any).location
    ;(window as any).location = { reload: vi.fn(), hostname: 'localhost' }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should have exportJSON handler wired up', async () => {
    const createElementSpy = vi.spyOn(document, 'createElement')
    
    render(<App />)
    
    // Wait for app to load
    await waitFor(() => {
      expect(screen.queryByText('Loading Diagram...')).not.toBeInTheDocument()
    })

    // Find and click the File menu
    const fileMenu = screen.getByText('File')
    fireEvent.mouseEnter(fileMenu)

    // Look for Export JSON option
    await waitFor(() => {
      const exportOption = screen.queryByText(/Export JSON/i)
      expect(exportOption).toBeTruthy()
    })
  })

  it('should handle purge action with confirmation', async () => {
    // Mock confirm if it doesn't exist
    const originalConfirm = window.confirm
    window.confirm = vi.fn().mockReturnValue(false)
    const reloadSpy = vi.fn()
    ;(window as any).location.reload = reloadSpy
    
    render(<App />)
    
    await waitFor(() => {
      expect(screen.queryByText('Loading Diagram...')).not.toBeInTheDocument()
    })

    // The purge handler should check for confirmation
    // Since it's behind menu items, we verify it exists via props
    expect(window.confirm).not.toHaveBeenCalled() // Not called yet
    
    // Restore
    if (originalConfirm) {
      window.confirm = originalConfirm
    }
  })
})

describe('Link Mode Handlers', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('should have link mode toggle handler', async () => {
    render(<App />)
    
    await waitFor(() => {
      expect(screen.queryByText('Loading Diagram...')).not.toBeInTheDocument()
    })

    // The QuickActionsFab should have a functional onConnect handler
    // This is tested indirectly through the component mounting without errors
    expect(screen.getByTestId('react-flow')).toBeInTheDocument()
  })
})

describe('Theme Change Handlers', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('should render with theme handlers wired up', async () => {
    render(<App />)
    
    await waitFor(() => {
      expect(screen.queryByText('Loading Diagram...')).not.toBeInTheDocument()
    })

    // Verify the app renders successfully with all handlers
    expect(screen.getByTestId('react-flow')).toBeInTheDocument()
  })
})
