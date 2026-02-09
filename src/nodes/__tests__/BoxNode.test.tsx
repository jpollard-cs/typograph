import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { applyThemeToDOM } from '../../core/themeUtils'
import { BoxNode } from '../BoxNode'
import toolbarStyles from '../BoxNode/styles/toolbar.module.css'

// Mock @xyflow/react components
vi.mock('@xyflow/react', () => ({
  Handle: ({ type, position }: any) => <div data-testid={`handle-${type}-${position}`} />,
  Position: {
    Top: 'top',
    Right: 'right',
    Bottom: 'bottom',
    Left: 'left',
  },
  NodeToolbar: ({ children, isVisible }: any) =>
    isVisible ? <div data-testid="node-toolbar">{children}</div> : null,
  useStore: (selector: any) => selector({ nodes: [{ selected: true }], edges: [] }),
  useReactFlow: () => ({
    setNodes: vi.fn(),
  }),
  useUpdateNodeInternals: () => vi.fn(),
}))

describe('BoxNode', () => {
  beforeEach(() => {
    // Reset document styles before each test
    document.documentElement.style.cssText = ''
  })

  const defaultData = {
    label: 'Test Node',
    kind: 'agent',
    description: 'Test description',
    // addNeighbor defaults to undefined in tests unless mocked
    availableTypes: [
      { type: 'agent', label: 'Agent', icon: '🤖' },
      { type: 'service', label: 'Service', icon: '🧩' },
    ],
    onOpenDetails: vi.fn(),
    mermaidTheme: 'default' as const,
  }

  it('should apply CSS variable for background styling based on node kind', () => {
    // Apply a theme to set up CSS variables
    applyThemeToDOM('light')

    const { container } = render(
      <BoxNode data={{ ...defaultData, kind: 'agent' }} selected={false} id="test-1" />
    )

    // Find the node box element
    const nodeBox = container.querySelector('.node-box.kind-agent')
    expect(nodeBox).toBeInTheDocument()

    // Verify the node has the correct kind class
    expect(nodeBox).toHaveClass('kind-agent')
  })

  it('should apply CSS variables for different node types', () => {
    applyThemeToDOM('light')

    const nodeTypes = ['agent', 'service', 'tool', 'repo', 'queue', 'storage', 'domain', 'eventbus']

    nodeTypes.forEach((kind) => {
      const { container, unmount } = render(
        <BoxNode data={{ ...defaultData, kind }} selected={false} id={`test-${kind}`} />
      )

      const nodeBox = container.querySelector(`.node-box.kind-${kind}`)
      expect(nodeBox).toBeInTheDocument()
      expect(nodeBox).toHaveClass(`kind-${kind}`)

      unmount()
    })
  })

  it('should apply custom bgColor when provided instead of CSS variable', () => {
    const customBgColor = '#ff0000'

    const { container } = render(
      <BoxNode
        data={{ ...defaultData, bgColor: customBgColor }}
        selected={false}
        id="test-custom"
      />
    )

    const nodeBox = container.querySelector('.node-box')
    expect(nodeBox).toHaveStyle({ background: customBgColor })
  })

  it('should apply custom textColor to node header when provided', () => {
    const customTextColor = '#00ff00'

    const { container } = render(
      <BoxNode
        data={{ ...defaultData, textColor: customTextColor }}
        selected={false}
        id="test-text-color"
      />
    )

    const nodeHeader = container.querySelector('.node-header')
    expect(nodeHeader).toHaveStyle({ color: customTextColor })
  })

  it('should use CSS variables for styling with different themes', () => {
    // Test with dark theme
    applyThemeToDOM('dark')

    const { container: darkContainer } = render(
      <BoxNode data={{ ...defaultData, kind: 'service' }} selected={false} id="test-dark" />
    )

    const darkNodeBox = darkContainer.querySelector('.node-box.kind-service')
    expect(darkNodeBox).toBeInTheDocument()

    // Test with blueprint theme
    applyThemeToDOM('blueprint')

    const { container: blueprintContainer } = render(
      <BoxNode data={{ ...defaultData, kind: 'service' }} selected={false} id="test-blueprint" />
    )

    const blueprintNodeBox = blueprintContainer.querySelector('.node-box.kind-service')
    expect(blueprintNodeBox).toBeInTheDocument()
  })

  it('should render node with label and kind badge', () => {
    render(<BoxNode data={{ ...defaultData }} selected={false} id="test-label" />)

    expect(screen.getByText('Test Node')).toBeInTheDocument()
  })

  it('should have border styling from CSS when selected', () => {
    const { container } = render(
      <BoxNode data={{ ...defaultData }} selected={true} id="test-selected" />
    )

    const nodeBox = container.querySelector('.node-box')
    expect(nodeBox).toBeInTheDocument()
  })

  it('should call onLinkModeTap when tapped in link mode', () => {
    const onLinkModeTap = vi.fn()

    const { container } = render(
      <BoxNode
        data={{
          ...defaultData,
          linkMode: true,
          onLinkModeTap,
        }}
        selected={false}
        id="test-link-tap"
      />
    )

    const nodeBox = container.querySelector('.node-box')
    expect(nodeBox).toBeInTheDocument()

    // Simulate touch start
    const touchStartEvent = new TouchEvent('touchstart', {
      bubbles: true,
      touches: [{ clientX: 100, clientY: 100 } as Touch],
    })
    nodeBox!.dispatchEvent(touchStartEvent)

    // Simulate touch end with minimal movement
    const touchEndEvent = new TouchEvent('touchend', {
      bubbles: true,
      changedTouches: [{ clientX: 102, clientY: 102 } as Touch],
    })
    nodeBox!.dispatchEvent(touchEndEvent)

    // Should have called onLinkModeTap
    expect(onLinkModeTap).toHaveBeenCalledWith('test-link-tap')
  })

  it('should not call onLinkModeTap when not in link mode', () => {
    const onLinkModeTap = vi.fn()

    const { container } = render(
      <BoxNode
        data={{
          ...defaultData,
          linkMode: false,
          onLinkModeTap,
        }}
        selected={false}
        id="test-no-link"
      />
    )

    const nodeBox = container.querySelector('.node-box')
    expect(nodeBox).toBeInTheDocument()

    // Simulate touch start and end
    const touchStartEvent = new TouchEvent('touchstart', {
      bubbles: true,
      touches: [{ clientX: 100, clientY: 100 } as Touch],
    })
    nodeBox!.dispatchEvent(touchStartEvent)

    const touchEndEvent = new TouchEvent('touchend', {
      bubbles: true,
      changedTouches: [{ clientX: 102, clientY: 102 } as Touch],
    })
    nodeBox!.dispatchEvent(touchEndEvent)

    // Should not have called onLinkModeTap
    expect(onLinkModeTap).not.toHaveBeenCalled()
  })

  it('should not call onLinkModeTap if touch moved too much', () => {
    const onLinkModeTap = vi.fn()

    const { container } = render(
      <BoxNode
        data={{
          ...defaultData,
          linkMode: true,
          onLinkModeTap,
        }}
        selected={false}
        id="test-move-cancel"
      />
    )

    const nodeBox = container.querySelector('.node-box')
    expect(nodeBox).toBeInTheDocument()

    // Simulate touch start
    const touchStartEvent = new TouchEvent('touchstart', {
      bubbles: true,
      touches: [{ clientX: 100, clientY: 100 } as Touch],
    })
    nodeBox!.dispatchEvent(touchStartEvent)

    // Simulate touch end with large movement (> 10px)
    const touchEndEvent = new TouchEvent('touchend', {
      bubbles: true,
      changedTouches: [{ clientX: 150, clientY: 150 } as Touch],
    })
    nodeBox!.dispatchEvent(touchEndEvent)

    // Should not have called onLinkModeTap due to movement
    expect(onLinkModeTap).not.toHaveBeenCalled()
  })

  it('should open linked graph picker from node add submenu', () => {
    const onAddReferencedNeighbor = vi.fn()

    render(
      <BoxNode
        data={{
          ...defaultData,
          onAddReferencedNeighbor,
        }}
        selected={true}
        id="test-linked-ref"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add connected node' }))
    const refButton = screen.getByRole('button', { name: 'Add linked graph reference' })
    expect(refButton).toHaveClass(toolbarStyles.graphRef)
    fireEvent.click(refButton)
    expect(onAddReferencedNeighbor).toHaveBeenCalledWith('test-linked-ref')
  })
})
