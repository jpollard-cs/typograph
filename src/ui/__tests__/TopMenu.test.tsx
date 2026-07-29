import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { TopMenu } from '../TopMenu'

vi.mock('../LayoutSettings', () => ({
  LayoutSettings: (props: any) => (
    <div data-testid="layout-settings-mock">
      <label htmlFor="mock-layout-algorithm">Algorithm</label>
      <select
        id="mock-layout-algorithm"
        value={props.algorithm}
        onChange={(event) => props.onAlgorithmChange?.(event.target.value)}
      >
        <option value="layered">Layered (Hierarchical)</option>
        <option value="force">Force (Network)</option>
        <option value="radial">Radial</option>
        <option value="tree">Tree</option>
        <option value="mrtree">Multi-Root Tree</option>
        <option value="box">Box</option>
        <option value="stress">Stress</option>
      </select>

      <label htmlFor="mock-layout-direction">Direction</label>
      <select
        id="mock-layout-direction"
        value={props.direction}
        onChange={(event) => props.onDirectionChange?.(event.target.value)}
      >
        <option value="RIGHT">Left → Right</option>
        <option value="DOWN">Top → Bottom</option>
      </select>

      <label htmlFor="mock-edge-routing">Edge Routing</label>
      <select
        id="mock-edge-routing"
        value={props.edgeRouting}
        onChange={(event) => props.onEdgeRoutingChange?.(event.target.value)}
      >
        <option value="ORTHOGONAL">Orthogonal</option>
        <option value="POLYLINE">Polyline (Straight)</option>
      </select>
    </div>
  ),
}))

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
    onImportJSON: vi.fn(),
    onShowHistory: vi.fn(),
    unsavedCount: 0,
    selectionCount: 0,
    showMinimap: false,
    onToggleMinimap: vi.fn(),
    availableTypes: [
      { type: 'agent', label: 'Agent', icon: '🤖' },
      { type: 'service', label: 'Service', icon: '🧩' },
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
    onEdgeRoutingChange: vi.fn(),
  }

  it('removes every document mutation control in read-only mode', () => {
    render(
      <TopMenu
        {...defaultProps}
        readOnly
        exportPlugins={[
          {
            format: 'json',
            menuLabel: 'Export Typograph Document',
            description: 'JSON format',
            extension: '.typograph.json',
            export: vi.fn(),
          },
        ]}
        importPlugins={[
          {
            format: 'json',
            menuLabel: 'Open Typograph Document...',
            description: 'JSON format',
            extensions: ['.typograph.json', '.typograph-types.json'],
            import: vi.fn(),
          },
        ]}
        onManageDocuments={vi.fn()}
        onOpenFromUrl={vi.fn()}
        onCopyShareLink={vi.fn()}
      />
    )

    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'History' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Insert' })).not.toBeInTheDocument()

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'File' }))
    expect(screen.getByRole('button', { name: 'Export Typograph Document' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open from URL...' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy share link...' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Open Typograph Document...' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'My Diagrams...' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear All' })).not.toBeInTheDocument()

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'View' }))
    expect(screen.getByRole('button', { name: 'Fit View' })).toBeInTheDocument()
    expect(screen.queryByTestId('layout-settings-mock')).not.toBeInTheDocument()
    expect(screen.queryByText('Appearance')).not.toBeInTheDocument()
  })

  it('offers find and replace in description from the Edit menu', () => {
    const onFindInDescription = vi.fn()
    const onReplaceInDescription = vi.fn()
    render(
      <TopMenu
        {...defaultProps}
        selectionCount={1}
        canFindInDescription
        onFindInDescription={onFindInDescription}
        onReplaceInDescription={onReplaceInDescription}
      />
    )

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Find in Description...' }))
    expect(onFindInDescription).toHaveBeenCalledTimes(1)

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Replace in Description...' }))
    expect(onReplaceInDescription).toHaveBeenCalledTimes(1)
  })

  it('should include all supported layout algorithms', () => {
    render(<TopMenu {...defaultProps} />)

    // Open View menu
    fireEvent.mouseEnter(screen.getByText('View'))

    // Find the algorithm dropdown
    const algorithmSelect = screen.getByDisplayValue('Layered (Hierarchical)')
    expect(algorithmSelect).toBeInTheDocument()

    // Check all options in the select
    const options = Array.from(algorithmSelect.querySelectorAll('option'))
    const optionValues = options.map((opt) => opt.getAttribute('value'))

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
    screen.getByDisplayValue('Layered (Hierarchical)')

    // Verify layered option exists
    expect(screen.getByText('Layered (Hierarchical)')).toBeInTheDocument()

    // Verify force option exists (with node limit hint)
    expect(screen.getByText(/Force \(Network\)/)).toBeInTheDocument()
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

  describe('File Menu - Plugin System', () => {
    it('should render fallback export/import buttons when no plugins provided', () => {
      render(<TopMenu {...defaultProps} onOpenTypographFolder={vi.fn()} supportsFolderOpen />)

      // Open File menu
      fireEvent.mouseEnter(screen.getByText('File'))

      // Should show fallback export buttons
      expect(screen.getByText('Export Typograph Document')).toBeInTheDocument()
      expect(screen.queryByText('Export Snapshot (HTML)')).not.toBeInTheDocument()
      expect(screen.getByText('Open Typograph Document...')).toBeInTheDocument()
      expect(screen.getByText('Open Typograph Folder...')).toBeInTheDocument()
    })

    it('should render fallback export/import buttons when plugins are empty arrays', () => {
      render(
        <TopMenu
          {...defaultProps}
          exportPlugins={[]}
          importPlugins={[]}
          onOpenTypographFolder={vi.fn()}
          supportsFolderOpen
        />
      )

      // Open File menu
      fireEvent.mouseEnter(screen.getByText('File'))

      // Should show fallback export buttons
      expect(screen.getByText('Export Typograph Document')).toBeInTheDocument()
      expect(screen.queryByText('Export Snapshot (HTML)')).not.toBeInTheDocument()
      expect(screen.getByText('Open Typograph Document...')).toBeInTheDocument()
      expect(screen.getByText('Open Typograph Folder...')).toBeInTheDocument()
    })

    it('should render dynamic export plugins when provided', () => {
      const mockExportPlugins = [
        {
          format: 'json',
          menuLabel: 'Export Typograph Document',
          description: 'JSON format',
          extension: '.typograph.json',
          export: vi.fn(),
        },
        {
          format: 'mermaid',
          menuLabel: 'Export Mermaid',
          description: 'Mermaid format',
          extension: '.mmd',
          export: vi.fn(),
        },
      ]
      const onExport = vi.fn()

      render(<TopMenu {...defaultProps} exportPlugins={mockExportPlugins} onExport={onExport} />)

      // Open File menu
      fireEvent.mouseEnter(screen.getByText('File'))

      // Should show plugin-based export buttons
      expect(screen.getByText('Export Typograph Document')).toBeInTheDocument()
      expect(screen.getByText('Export Mermaid')).toBeInTheDocument()
    })

    it('should render dynamic import plugins when provided', () => {
      const mockImportPlugins = [
        {
          format: 'json',
          menuLabel: 'Open Typograph Document...',
          description: 'JSON format',
          extensions: ['.typograph.json', '.typograph-types.json'],
          import: vi.fn(),
        },
      ]
      const onImport = vi.fn()

      render(<TopMenu {...defaultProps} importPlugins={mockImportPlugins} onImport={onImport} />)

      // Open File menu
      fireEvent.mouseEnter(screen.getByText('File'))

      // Should show plugin-based import button
      expect(screen.getByText('Open Typograph Document...')).toBeInTheDocument()
    })

    it('should call onExport when plugin export button is clicked', () => {
      const mockExportPlugins = [
        {
          format: 'json',
          menuLabel: 'Export Typograph Document',
          description: 'JSON format',
          extension: '.typograph.json',
          export: vi.fn(),
        },
      ]
      const onExport = vi.fn()

      render(<TopMenu {...defaultProps} exportPlugins={mockExportPlugins} onExport={onExport} />)

      // Open File menu and click export
      fireEvent.mouseEnter(screen.getByText('File'))
      fireEvent.click(screen.getByText('Export Typograph Document'))

      // Should call onExport with the format
      expect(onExport).toHaveBeenCalledWith('json')
    })

    it('should call legacy onExportJSON when no plugins provided', () => {
      const onExportJSON = vi.fn()
      render(<TopMenu {...defaultProps} onExportJSON={onExportJSON} />)

      // Open File menu and click export
      fireEvent.mouseEnter(screen.getByText('File'))
      fireEvent.click(screen.getByText('Export Typograph Document'))

      // Should call legacy handler
      expect(onExportJSON).toHaveBeenCalled()
    })
  })

  describe('View Menu - Minimap Toggle', () => {
    it('should render minimap toggle at the top of View menu', () => {
      render(<TopMenu {...defaultProps} showMinimap={true} />)

      // Open View menu
      fireEvent.mouseEnter(screen.getByText('View'))

      // Should show minimap toggle with label "Minimap"
      expect(screen.getByText('Minimap')).toBeInTheDocument()

      // Should have toggle with on state (MenuToggle uses label, not button)
      const minimapLabel = screen.getByText('Minimap').closest('label')
      expect(minimapLabel).toHaveClass('active')
    })

    it('should toggle minimap state when clicked', () => {
      const onToggleMinimap = vi.fn()
      render(<TopMenu {...defaultProps} showMinimap={false} onToggleMinimap={onToggleMinimap} />)

      // Open View menu
      fireEvent.mouseEnter(screen.getByText('View'))

      // Should show minimap toggle with label "Minimap"
      expect(screen.getByText('Minimap')).toBeInTheDocument()

      // Click the toggle (MenuToggle uses label, not button)
      const minimapLabel = screen.getByText('Minimap').closest('label')
      expect(minimapLabel).toBeInTheDocument()
      expect(minimapLabel).not.toHaveClass('active')
      fireEvent.click(minimapLabel!)

      // Should call onToggleMinimap
      expect(onToggleMinimap).toHaveBeenCalled()
    })

    it('should show correct active class based on state', () => {
      const { rerender } = render(<TopMenu {...defaultProps} showMinimap={true} />)

      // Open View menu
      fireEvent.mouseEnter(screen.getByText('View'))

      // When ON, should have active class (MenuToggle uses label, not button)
      const minimapLabel = screen.getByText('Minimap').closest('label')
      expect(minimapLabel).toHaveClass('active')

      // Rerender with showMinimap=false
      rerender(<TopMenu {...defaultProps} showMinimap={false} />)

      // When OFF, should not have active class
      const minimapLabelOff = screen.getByText('Minimap').closest('label')
      expect(minimapLabelOff).not.toHaveClass('active')
    })
  })

  describe('View Menu - Theme Plugins', () => {
    it('should render theme options from registered theme plugins when provided', () => {
      const themePlugins = [
        {
          id: 'dark' as const,
          label: 'Dark',
          description: 'Dark theme',
          sortOrder: 20,
        },
        {
          id: 'light' as const,
          label: 'Light',
          description: 'Light theme',
          sortOrder: 10,
        },
      ]

      render(<TopMenu {...defaultProps} themePlugins={themePlugins} />)

      // Open View menu
      fireEvent.mouseEnter(screen.getByText('View'))

      const themeSelect = screen.getByDisplayValue('Light')
      const options = Array.from(themeSelect.querySelectorAll('option')).map((opt) => opt.value)

      // Sorted by sortOrder
      expect(options).toEqual(['light', 'dark'])
    })

    it('hides both Tron themes until the easter egg is unlocked', () => {
      const themePlugins = [
        {
          id: 'light' as const,
          label: 'Light',
          description: 'Light theme',
          sortOrder: 10,
        },
        {
          id: 'tron' as const,
          label: 'Tron Glow',
          description: 'Tron theme',
          sortOrder: 60,
        },
        {
          id: 'tron-music' as const,
          label: 'Tron Music',
          description: 'Audio-reactive Tron theme',
          sortOrder: 70,
        },
      ]

      const { rerender } = render(<TopMenu {...defaultProps} themePlugins={themePlugins} />)
      fireEvent.mouseEnter(screen.getByText('View'))

      let themeSelect = screen.getByLabelText<HTMLSelectElement>('Theme')
      expect(Array.from(themeSelect.options, (option) => option.value)).toEqual(['light'])

      rerender(<TopMenu {...defaultProps} themePlugins={themePlugins} tronThemesUnlocked={true} />)
      themeSelect = screen.getByLabelText<HTMLSelectElement>('Theme')
      expect(Array.from(themeSelect.options, (option) => option.value)).toEqual([
        'light',
        'tron',
        'tron-music',
      ])
    })
  })

  describe('View Menu - Advanced Settings', () => {
    it('renders and triggers advanced settings entry when configured', () => {
      const onOpenAdvancedSettings = vi.fn()
      render(<TopMenu {...defaultProps} onOpenAdvancedSettings={onOpenAdvancedSettings} />)

      fireEvent.mouseEnter(screen.getByText('View'))
      const button = screen.getByRole('button', { name: /advanced view settings/i })
      expect(button).toBeInTheDocument()

      fireEvent.click(button)
      expect(onOpenAdvancedSettings).toHaveBeenCalledTimes(1)
      expect(onOpenAdvancedSettings).toHaveBeenCalledWith('view')
    })

    it('opens advanced settings from the mobile View menu', async () => {
      const onOpenAdvancedSettings = vi.fn()
      const originalInnerWidth = window.innerWidth

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: 390,
      })

      render(<TopMenu {...defaultProps} onOpenAdvancedSettings={onOpenAdvancedSettings} />)
      act(() => {
        window.dispatchEvent(new Event('resize'))
      })

      fireEvent.click(screen.getByText('View'))

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /advanced view settings/i })).toBeInTheDocument()
      })

      fireEvent.click(screen.getByRole('button', { name: /advanced view settings/i }))
      expect(onOpenAdvancedSettings).toHaveBeenCalledTimes(1)
      expect(onOpenAdvancedSettings).toHaveBeenCalledWith('view')

      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: originalInnerWidth,
      })
      act(() => {
        window.dispatchEvent(new Event('resize'))
      })
    })

    it('shows a toolbar settings shortcut when advanced settings are enabled', () => {
      const onOpenAdvancedSettings = vi.fn()
      render(<TopMenu {...defaultProps} onOpenAdvancedSettings={onOpenAdvancedSettings} />)

      const toolbarButton = screen.getByRole('button', { name: /open advanced settings/i })
      expect(toolbarButton).toBeInTheDocument()

      fireEvent.click(toolbarButton)
      expect(onOpenAdvancedSettings).toHaveBeenCalledTimes(1)
      expect(onOpenAdvancedSettings).toHaveBeenCalledWith('view')
    })
  })

  describe('Toolbar delete action', () => {
    it('hides delete quick action when hideDeleteAction is true', () => {
      render(<TopMenu {...defaultProps} selectionCount={1} hideDeleteAction={true} />)

      expect(screen.queryByText('Delete (1)')).not.toBeInTheDocument()
    })
  })
})
