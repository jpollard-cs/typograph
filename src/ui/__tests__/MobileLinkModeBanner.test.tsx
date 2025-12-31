import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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
                    <div 
                        key={n.id} 
                        data-testid={`node-${n.id}`}
                        data-link-mode={n.data.linkMode}
                    >
                        {n.data.label}
                        <button 
                            data-testid={`start-link-${n.id}`}
                            onClick={() => n.data.onStartLinkMode?.(n.id)}
                        >
                            Start Link
                        </button>
                        <button 
                            data-testid={`tap-link-${n.id}`}
                            onClick={() => n.data.onLinkModeTap?.(n.id)}
                        >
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

/**
 * Helper to simulate window resize and media query changes
 */
const setViewportWidth = (width: number) => {
    // Set window.innerWidth
    Object.defineProperty(window, 'innerWidth', {
        writable: true,
        configurable: true,
        value: width,
    })
    
    // Mock matchMedia to return correct mobile/desktop state
    Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn().mockImplementation(query => ({
            matches: query === '(max-width: 768px)' ? width <= 768 : width > 768,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        })),
    })
    
    // Trigger resize event
    window.dispatchEvent(new Event('resize'))
}

describe('Mobile Link Mode Banner', () => {
    beforeEach(() => {
        localStorage.clear()
        vi.clearAllMocks()
    })

    afterEach(() => {
        // Reset viewport to default desktop size
        setViewportWidth(1024)
    })

    const waitForLoad = async () => {
        await waitForElementToBeRemoved(() => screen.queryByText('Loading Diagram...'))
    }

    describe('Desktop Viewport (>= 768px)', () => {
        beforeEach(() => {
            setViewportWidth(1024)
        })

        it('should render desktop banner when link mode is active', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            expect(nodes.length).toBeGreaterThan(0)

            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Wait for desktop banner to appear in DOM
            // Desktop banner is inside .fab-link-mode-indicator
            // Note: In test environment, CSS doesn't hide elements, so we just check presence
            const desktopBanner = await screen.findByText(/Link Mode Active - Click two nodes to connect|1\/2 - Click the target node/)
            expect(desktopBanner).toBeInTheDocument()
            
            // Verify it's in the desktop banner container
            const fabBanner = desktopBanner.closest('.fab-link-mode-indicator')
            expect(fabBanner).toBeInTheDocument()
        })

        it('should render mobile banner in DOM (CSS controls visibility)', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Mobile banner WILL be in DOM (CSS controls visibility)
            // We verify it has the correct class so CSS can hide it on desktop
            const mobileBanner = await screen.findByText(/Link Mode - Tap 2 nodes|1\/2 - Tap target node/)
            const mobileBadge = mobileBanner.closest('.mobile-link-mode-badge')
            const mobileContainer = mobileBadge?.parentElement
            
            expect(mobileContainer).toHaveClass('mobile-link-mode-banner')
            // In a real browser, CSS would hide this element on desktop viewports
        })
    })

    describe('Mobile Banner Functionality', () => {
        beforeEach(() => {
            setViewportWidth(375) // iPhone SE width
        })

        it('should render mobile banner when link mode is active', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            expect(nodes.length).toBeGreaterThan(0)

            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode - this also selects the first node
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // After clicking start link, banner shows "1/2" since first node is already selected
            const mobileBanner = await screen.findByText('1/2 - Tap target node')
            expect(mobileBanner).toBeInTheDocument()
            
            // Verify it's in the mobile banner container
            const badge = mobileBanner.closest('.mobile-link-mode-badge')
            expect(badge).toBeInTheDocument()
            expect(badge?.parentElement).toHaveClass('mobile-link-mode-banner')
        })

        it('should update mobile banner text after selecting first node', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            expect(nodes.length).toBeGreaterThan(1)

            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode - this selects the first node
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Should show "1/2 - Tap target node" since first node is selected
            expect(await screen.findByText('1/2 - Tap target node')).toBeInTheDocument()
        })

        it('should dismiss link mode when mobile banner is clicked', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Wait for mobile banner to appear
            const mobileBanner = await screen.findByText('1/2 - Tap target node')
            expect(mobileBanner).toBeInTheDocument()

            // Click the banner to dismiss
            const badgeElement = mobileBanner.closest('.mobile-link-mode-badge')
            expect(badgeElement).toBeInTheDocument()
            fireEvent.click(badgeElement!)

            // Banner should disappear
            await waitFor(() => {
                expect(screen.queryByText('1/2 - Tap target node')).not.toBeInTheDocument()
            })

            // Link mode should be deactivated (check node data attribute)
            await waitFor(() => {
                const updatedNode = screen.getByTestId(`node-${firstNodeId}`)
                expect(updatedNode.getAttribute('data-link-mode')).toBe('false')
            })
        })

        it('should hide mobile banner after completing link', async () => {
            render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            expect(nodes.length).toBeGreaterThan(1)

            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''
            const secondNode = nodes[1]
            const secondNodeId = secondNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode - this selects first node
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Verify banner appears
            expect(await screen.findByText('1/2 - Tap target node')).toBeInTheDocument()

            // Tap second node to complete the link
            const secondTapBtn = screen.getByTestId(`tap-link-${secondNodeId}`)
            fireEvent.click(secondTapBtn)

            // Banner should disappear
            await waitFor(() => {
                expect(screen.queryByText('1/2 - Tap target node')).not.toBeInTheDocument()
            })
        })
    })

    describe('Responsive Behavior', () => {
        it('should render both desktop and mobile banners in DOM with appropriate classes', async () => {
            // Note: In test environment, CSS media queries don't hide elements
            // We verify both banners render with correct classes so CSS can control visibility
            
            const { rerender } = render(<App />)
            await waitForLoad()

            // Wait for nodes to appear
            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Both banners should be in the DOM
            await waitFor(() => {
                // Desktop banner (in QuickActionsFab) - shows 1/2 since first node selected
                const desktopText = screen.getByText(/1\/2 - Click the target node/)
                const desktopBanner = desktopText.closest('.fab-link-mode-indicator')
                expect(desktopBanner).toBeInTheDocument()
                
                // Mobile banner - shows 1/2 since first node selected
                const mobileText = screen.getByText('1/2 - Tap target node')
                const mobileBanner = mobileText.closest('.mobile-link-mode-banner')
                expect(mobileBanner).toBeInTheDocument()
                
                // In a real browser, CSS media queries would hide one or the other
                // based on viewport width. Here we just verify both render correctly.
            })
        })
    })

    describe('Banner Content', () => {
        it('should render link icon in mobile banner', async () => {
            render(<App />)
            await waitForLoad()

            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Find the banner
            const mobileBanner = await screen.findByText('1/2 - Tap target node')
            const badge = mobileBanner.closest('.mobile-link-mode-badge')
            
            // Check that SVG is present (link icon)
            const svg = badge?.querySelector('svg')
            expect(svg).toBeInTheDocument()
            expect(svg?.getAttribute('width')).toBe('16')
            expect(svg?.getAttribute('height')).toBe('16')
        })

        it('should have click title attribute on mobile banner', async () => {
            render(<App />)
            await waitForLoad()

            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // Find the banner badge
            const mobileBanner = await screen.findByText('1/2 - Tap target node')
            const badge = mobileBanner.closest('.mobile-link-mode-badge')
            
            // Should have title attribute indicating tap to exit
            expect(badge?.getAttribute('title')).toBe('Tap to exit link mode')
        })
        
        it('should render both banners with different text styles', async () => {
            render(<App />)
            await waitForLoad()

            const nodes = await screen.findAllByTestId(/^node-/)
            const firstNode = nodes[0]
            const firstNodeId = firstNode.getAttribute('data-testid')?.replace('node-', '') || ''

            // Start link mode
            const startLinkBtn = screen.getByTestId(`start-link-${firstNodeId}`)
            fireEvent.click(startLinkBtn)

            // After clicking start link, the desktop banner should appear
            // It might show either initial text or step 1/2 text depending on click handler
            const desktopText = await screen.findByText(/Link Mode Active - Click two nodes to connect|1\/2 - Click the target node/)
            expect(desktopText).toBeInTheDocument()
            
            // Mobile banner should appear with shortened text
            const mobileText = screen.getByText(/Link Mode - Tap 2 nodes|1\/2 - Tap target node/)
            expect(mobileText).toBeInTheDocument()
            
            // Verify they're in different containers
            const desktopContainer = desktopText.closest('.fab-link-mode-indicator')
            const mobileContainer = mobileText.closest('.mobile-link-mode-banner')
            
            expect(desktopContainer).not.toBe(mobileContainer)
            expect(desktopContainer).toBeInTheDocument()
            expect(mobileContainer).toBeInTheDocument()
        })
    })
})
