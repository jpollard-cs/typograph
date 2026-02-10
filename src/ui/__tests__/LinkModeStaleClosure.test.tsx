import {
  render,
  screen,
  fireEvent,
  waitFor,
  waitForElementToBeRemoved,
} from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import App from '../App'

vi.mock('../../core/graphSchema', (importOriginal) =>
  importOriginal<typeof import('../../core/graphSchema')>().then((actual) => ({
    ...actual,
    getDefaultDocWithLayout: () =>
      Promise.resolve({
        ...actual.DEFAULT_DOC,
        title: 'Test Link Mode Diagram',
        snapshot: {
          nodes: [
            { id: 'n1', type: 'agent', label: 'Node 1', position: { x: 0, y: 0 }, data: {} },
            { id: 'n2', type: 'service', label: 'Node 2', position: { x: 260, y: 0 }, data: {} },
          ],
          edges: [],
        },
      }),
  }))
)

// Mock React Flow to avoid canvas issues in JSDOM
interface MockNode {
  id: string
  data: {
    label: string
    linkMode?: boolean
    onStartLinkMode?: (id: string) => void
    onLinkModeTap?: (id: string) => void
    [key: string]: unknown
  }
}

vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  type ReactBox = typeof import('@xyflow/react')

  return {
    ...actual,
    ReactFlow: ({ children, nodes }: { children: React.ReactNode; nodes: MockNode[] }) => (
      <div data-testid="react-flow">
        {nodes.map((n) => (
          <div key={n.id} data-testid={`node-${n.id}`} data-link-mode={n.data.linkMode}>
            {n.data.label}
            <button
              data-testid={`start-link-${n.id}`}
              onClick={() => n.data.onStartLinkMode?.(n.id)}
            >
              Start Link
            </button>
            <button data-testid={`tap-link-${n.id}`} onClick={() => n.data.onLinkModeTap?.(n.id)}>
              Tap Link
            </button>
          </div>
        ))}
        {children}
      </div>
    ),
    Background: () => <div>Background</div>,
    Controls: () => <div>Controls</div>,
    MiniMap: () => <div>MiniMap</div>,
    ReactFlowProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    useNodesState: (initial: MockNode[]) => {
      const [nodes, setNodes] = (actual as ReactBox).useNodesState(initial as any)
      return [nodes, setNodes, vi.fn()] as any // Mock onNodesChange
    },
    useEdgesState: (initial: unknown[]) => {
      const [edges, setEdges] = (actual as ReactBox).useEdgesState(initial as any)
      return [edges, setEdges, vi.fn()] as any // Mock onEdgesChange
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

describe('Link Mode Stale Closure Issue', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  const waitForLoad = async () => {
    await waitForElementToBeRemoved(() => screen.queryByText('Loading Diagram...'))
  }

  it('should update linkMode state in node data when entering/exiting link mode', async () => {
    render(<App />)
    await waitForLoad()

    // Wait for nodes to appear
    const nodes = await screen.findAllByTestId(/^node-/)
    expect(nodes.length).toBeGreaterThan(0)

    const firstNode = nodes[0]
    const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

    // Initially, linkMode should be false
    expect(firstNode.getAttribute('data-link-mode')).toBe('false')

    // Start link mode by clicking the start link button
    const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
    fireEvent.click(startLinkBtn)

    // After starting link mode, the linkMode should be true
    // This is where the stale closure issue would manifest:
    // If toRFNode doesn't have linkMode in its deps, the nodes won't re-render with new linkMode value
    await waitFor(
      () => {
        const updatedNode = screen.getByTestId(`node-${firstNodeId}`)
        expect(updatedNode.getAttribute('data-link-mode')).toBe('true')
      },
      { timeout: 2000 }
    )

    // Now tap on a different node to complete the link
    if (nodes.length > 1) {
      const secondNode = nodes[1]
      const secondNodeId = secondNode.getAttribute('data-testid')?.replace('node-', '') || ''
      const tapLinkBtn = screen.getByTestId(`tap-link-${secondNodeId}`)
      fireEvent.click(tapLinkBtn)

      // After completing the link, linkMode should be back to false
      await waitFor(
        () => {
          const updatedNode = screen.getByTestId(`node-${firstNodeId}`)
          expect(updatedNode.getAttribute('data-link-mode')).toBe('false')
        },
        { timeout: 2000 }
      )
    }
  })

  it('should have fresh handler references when linkMode changes', async () => {
    render(<App />)
    await waitForLoad()

    // Wait for nodes to appear
    const nodes = await screen.findAllByTestId(/^node-/)
    expect(nodes.length).toBeGreaterThan(1)

    const firstNode = nodes[0]
    const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''
    const secondNode = nodes[1]
    const secondNodeId = secondNode.getAttribute('data-testid')?.replace('node-', '') || ''

    // Start link mode from first node
    const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
    fireEvent.click(startLinkBtn)

    // Wait for linkMode to update
    await waitFor(() => {
      const updatedNode = screen.getByTestId(`node-${firstNodeId}`)
      expect(updatedNode.getAttribute('data-link-mode')).toBe('true')
    })

    // The tap handler on the second node should see the current linkMode state
    // If there's a stale closure, tapping the second node would not create the edge
    // because handleLinkModeTap would capture the old linkMode=false
    const tapLinkBtn = screen.getByTestId(`tap-link-${secondNodeId}`)
    fireEvent.click(tapLinkBtn)

    // After tapping, linkMode should return to false
    await waitFor(() => {
      const updatedNode = screen.getByTestId(`node-${firstNodeId}`)
      expect(updatedNode.getAttribute('data-link-mode')).toBe('false')
    })

    // Note: A more thorough test would also verify that an edge was actually created,
    // but that would require access to the domain model or checking the edges array
  })
})
