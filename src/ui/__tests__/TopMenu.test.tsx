import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { TopMenu } from '../TopMenu'

describe('TopMenu', () => {
  const defaultProps = {
    onLayout: vi.fn(),
    onFit: vi.fn(),
    onAddNode: vi.fn(),
    onDelete: vi.fn(),
    onConnect: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onPurge: vi.fn(),
    onExportJSON: vi.fn(),
    onExportSnapshot: vi.fn(),
    onImportJSON: vi.fn(),
    onShowHistory: vi.fn(),
    unsavedCount: 0,
    selectionCount: 0,
    showMinimap: false,
    onToggleMinimap: vi.fn(),
    availableTypes: [
      { type: 'agent', label: 'Agent', icon: '🤖' },
      { type: 'service', label: 'Service', icon: '🧩' }
    ],
    theme: 'light' as const,
    onThemeChange: vi.fn(),
    background: 'dots' as const,
    onBackgroundChange: vi.fn(),
    mermaidTheme: 'default' as const,
    onMermaidThemeChange: vi.fn(),
    layoutAlgorithm: 'layered' as const,
    onLayoutAlgorithmChange: vi.fn(),
    layoutDirection: 'RIGHT' as const,
    onLayoutDirectionChange: vi.fn(),
    edgeRouting: 'ORTHOGONAL' as const,
    onEdgeRoutingChange: vi.fn()
  }

  it('should include all supported layout algorithms', () => {
    render(<TopMenu {...defaultProps} />)

    // Open View menu
    fireEvent.mouseEnter(screen.getByText('View'))

    // Find the algorithm dropdown
    const algorithmSelect = screen.getByDisplayValue('Layered (Hierarchical)')
    expect(algorithmSelect).toBeInTheDocument()

    // Check all options in the select
    const options = Array.from(algorithmSelect.querySelectorAll('option'))
    const optionValues = options.map(opt => opt.getAttribute('value'))

    // Verify all layouts are available
    expect(optionValues).toContain('layered')
    expect(optionValues).toContain('force')
    expect(optionValues).toContain('radial')
    expect(optionValues).toContain('tree')
    expect(optionValues).toContain('mrtree')
    expect(optionValues).toContain('box')
    expect(optionValues).toContain('stress')
    expect(optionValues).toHaveLength(7)
  })

  it('should have layered and force algorithm options', () => {
    render(<TopMenu {...defaultProps} />)

    // Open View menu
    fireEvent.mouseEnter(screen.getByText('View'))

    // Find the algorithm dropdown
    const algorithmSelect = screen.getByDisplayValue('Layered (Hierarchical)')

    // Verify layered option exists
    expect(screen.getByText('Layered (Hierarchical)')).toBeInTheDocument()

    // Verify force option exists
    expect(screen.getByText('Force (Network)')).toBeInTheDocument()
  })

  it('should call onLayoutAlgorithmChange when algorithm is changed', () => {
    render(<TopMenu {...defaultProps} />)

    // Open View menu
    fireEvent.mouseEnter(screen.getByText('View'))

    // Find and change the algorithm dropdown
    const algorithmSelect = screen.getByDisplayValue('Layered (Hierarchical)')
    fireEvent.change(algorithmSelect, { target: { value: 'force' } })

    // Verify callback was called with correct value
    expect(defaultProps.onLayoutAlgorithmChange).toHaveBeenCalledWith('force')
  })
})
