import { useState, useRef, useEffect, useCallback, useMemo } from 'react'

import { MenuToggle } from './components/MenuToggle'
import { SettingSelect } from './components/SettingSelect'
import { LayoutSettings } from './LayoutSettings'

import type {
  TTheme,
  TBackgroundPattern,
  TLayoutAlgorithm,
  TLayoutDirection,
  TEdgeRouting,
} from '../core/graphSchema'
import type { IExportPlugin, IImportPlugin, IThemePlugin } from '../core/plugins/types'

type AdvancedSettingsTargetTab = 'accessibility' | 'view'

type Props = {
  readOnly?: boolean
  statusIndicator?: React.ReactNode
  onLayout: () => void
  onFit: () => void
  onAddNode: (kind: string) => void
  onDelete: () => void
  onConnect: () => void
  onGroup?: () => void
  onFindInDescription?: () => void
  onReplaceInDescription?: () => void
  canFindInDescription?: boolean
  onUndo: () => void
  onRedo: () => void
  onPurge: () => void
  onExportJSON: () => void
  onImportJSON: (files: File[]) => void
  onShowHistory: () => void
  unsavedCount: number
  selectionCount: number
  showMinimap: boolean
  onToggleMinimap: () => void
  availableTypes: Array<{ type: string; label: string; icon?: string }>

  // Plugin support
  exportPlugins?: IExportPlugin[]
  importPlugins?: IImportPlugin[]
  onExport?: (format: string) => void
  onImport?: (format: string, files: File[]) => void
  onOpenTypographDocument?: () => void
  onOpenTypographFolder?: () => void
  supportsFolderOpen?: boolean
  onOpenFromUrl?: () => void
  onCopyShareLink?: () => void
  onExportPreferences?: () => void
  onImportPreferences?: (file: File) => void
  onManageDocuments?: () => void
  onInsertGraph?: () => void

  // Theme and appearance
  themePlugins?: IThemePlugin[]
  tronThemesUnlocked?: boolean
  theme: TTheme
  onThemeChange: (theme: TTheme) => void
  background: TBackgroundPattern
  onBackgroundChange: (bg: TBackgroundPattern) => void

  // Layout settings
  layoutAlgorithm: TLayoutAlgorithm
  onLayoutAlgorithmChange: (algo: TLayoutAlgorithm) => void
  layoutDirection: TLayoutDirection
  onLayoutDirectionChange: (dir: TLayoutDirection) => void
  edgeRouting: TEdgeRouting
  onEdgeRoutingChange: (routing: TEdgeRouting) => void
  nodeSpacing?: number
  onNodeSpacingChange?: (spacing: number) => void
  layerSpacing?: number
  onLayerSpacingChange?: (spacing: number) => void
  nodeCount?: number
  autoLayoutOnGroup?: boolean
  onAutoLayoutOnGroupChange?: (enabled: boolean) => void

  // Debugging
  onStressTest?: () => void

  // View toggles
  hideUnlinked?: boolean
  onToggleHideUnlinked?: () => void
  onOpenAdvancedSettings?: (preferredTab?: AdvancedSettingsTargetTab) => void
  hideDeleteAction?: boolean

  // Filters
  filterText?: string
  onFilterChange?: (text: string) => void
}

export function TopMenu(props: Props & { onMenuStateChange?: (isOpen: boolean) => void }) {
  const [activeMenu, setActiveMenu] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const preferencesFileInputRef = useRef<HTMLInputElement>(null)
  const importFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({})
  const menuRef = useRef<HTMLDivElement>(null)
  const [isMobile, setIsMobile] = useState(false)

  const openTypographDocument = useCallback(() => {
    if (props.onOpenTypographDocument) {
      props.onOpenTypographDocument()
      return
    }
    fileInputRef.current?.click()
  }, [props.onOpenTypographDocument])

  const openImportPlugin = useCallback(
    (format: string) => {
      if (format === 'json' && props.onOpenTypographDocument) {
        props.onOpenTypographDocument()
        return
      }
      const input = importFileInputRefs.current[format]
      if (input) input.click()
    },
    [props.onOpenTypographDocument]
  )

  // Detect mobile
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // Notify parent when menu state changes
  // Note: Parent should memoize onMenuStateChange with useCallback to avoid unnecessary re-renders
  const { onMenuStateChange } = props
  useEffect(() => {
    onMenuStateChange?.(activeMenu !== null)
  }, [activeMenu, onMenuStateChange])

  // Mobile: toggle on click, Desktop: hover behavior
  const handleMenuClick = useCallback(
    (menu: string) => {
      if (isMobile) {
        setActiveMenu((prev) => (prev === menu ? null : menu))
      }
    },
    [isMobile]
  )

  const handleMouseEnter = (menu: string) => {
    if (!isMobile) setActiveMenu(menu)
  }
  const handleMouseLeave = () => {
    if (!isMobile) setActiveMenu(null)
  }

  // Close menu on outside click (mobile)
  useEffect(() => {
    if (!isMobile || !activeMenu) return

    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement
      // If clicking outside the menu bar
      if (menuRef.current && !menuRef.current.contains(target)) {
        setActiveMenu(null)
      }
    }

    // Use bubble phase to avoid conflicts with other event handlers
    // (capture phase was causing issues with menu overlay and dropdown interactions)
    document.addEventListener('touchstart', handleOutsideClick, false)
    document.addEventListener('mousedown', handleOutsideClick, false)

    return () => {
      document.removeEventListener('touchstart', handleOutsideClick, false)
      document.removeEventListener('mousedown', handleOutsideClick, false)
    }
  }, [isMobile, activeMenu])

  // Close menu handler for buttons
  const closeMenu = useCallback(() => {
    setActiveMenu(null)
  }, [])

  // Handle menu item click - close after action on mobile
  const handleMenuItemClick = useCallback(
    (action: () => void) => {
      action()
      if (isMobile) {
        setActiveMenu(null)
      }
    },
    [isMobile]
  )

  const [filter, setFilter] = useState('')

  useEffect(() => {
    if (activeMenu !== 'insert') {
      setFilter('')
    }
  }, [activeMenu])

  // Destructure onImport for stable callback dependency
  const { onImport } = props

  // Handler for import file changes
  const handleImportFileChange = useCallback(
    (format: string) => {
      return (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
          if (onImport) {
            onImport(format, Array.from(e.target.files))
          }
          // Reset value
          e.target.value = ''
        }
      }
    },
    [onImport]
  )

  const quickTypes = props.availableTypes.slice(0, 5)
  const canFindInDescription = props.canFindInDescription ?? props.selectionCount > 0
  const otherTypes = props.availableTypes.filter(
    (t) =>
      t.label.toLowerCase().includes(filter.toLowerCase()) &&
      (!filter ? !quickTypes.includes(t) : true)
  )

  const themeOptions: Array<{ id: TTheme; label: string }> = useMemo(() => {
    if (props.themePlugins && props.themePlugins.length > 0) {
      return [...props.themePlugins]
        .filter(
          (plugin) =>
            (plugin.id !== 'tron' && plugin.id !== 'tron-music') || props.tronThemesUnlocked
        )
        .sort(
          (a, b) =>
            (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) ||
            a.label.localeCompare(b.label)
        )
        .map((plugin) => ({ id: plugin.id, label: plugin.label }))
    }

    return [
      { id: 'light', label: 'Light' },
      { id: 'dark', label: 'Dark' },
      { id: 'neutral', label: 'Neutral' },
      { id: 'blueprint', label: 'Blueprint' },
      { id: 'pastel', label: 'Pastel' },
      ...(props.tronThemesUnlocked
        ? ([
            { id: 'tron', label: 'Tron Glow' },
            { id: 'tron-music', label: 'Tron Glow with music' },
          ] as const)
        : []),
    ]
  }, [props.themePlugins, props.tronThemesUnlocked])

  return (
    <div className={`top-menu ${isMobile && activeMenu ? 'menu-open' : ''}`} ref={menuRef}>
      {/* Mobile overlay for tap-outside dismiss */}
      {isMobile && activeMenu && <div className="menu-overlay" onClick={closeMenu} />}

      <div className="menu-bar">
        <div
          className="menu-group"
          onMouseEnter={() => handleMouseEnter('file')}
          onMouseLeave={handleMouseLeave}
        >
          <button
            className={`menu-btn ${activeMenu === 'file' ? 'active' : ''}`}
            onClick={() => handleMenuClick('file')}
          >
            File
          </button>
          {activeMenu === 'file' && (
            <div className="dropdown">
              {isMobile && (
                <div className="dropdown-header">
                  <span>File</span>
                  <button className="dropdown-close" onClick={closeMenu}>
                    ✕
                  </button>
                </div>
              )}

              {/* Dynamic Export Plugins */}
              {!props.readOnly && (
                <button
                  onClick={() => handleMenuItemClick(props.onManageDocuments || (() => {}))}
                  style={{ fontWeight: 600, borderBottom: '1px solid var(--border)' }}
                >
                  <i className="fa-solid fa-folder-open" style={{ marginRight: 8 }} />
                  My Diagrams...
                </button>
              )}
              {props.exportPlugins && props.exportPlugins.length > 0 ? (
                props.exportPlugins.map((plugin) => (
                  <button
                    key={plugin.format}
                    onClick={() => handleMenuItemClick(() => props.onExport?.(plugin.format))}
                  >
                    {plugin.menuLabel}{' '}
                    {plugin.format === 'json' &&
                      props.unsavedCount > 0 &&
                      `(${props.unsavedCount}*)`}
                  </button>
                ))
              ) : (
                <button onClick={() => handleMenuItemClick(props.onExportJSON)}>
                  Export Typograph Document {props.unsavedCount > 0 && `(${props.unsavedCount}*)`}
                </button>
              )}

              {(props.onOpenFromUrl || props.onCopyShareLink) && (
                <>
                  <div className="separator" />
                  {props.onOpenFromUrl && (
                    <button onClick={() => handleMenuItemClick(() => props.onOpenFromUrl?.())}>
                      Open from URL...
                    </button>
                  )}
                  {props.onCopyShareLink && (
                    <button onClick={() => handleMenuItemClick(() => props.onCopyShareLink?.())}>
                      Copy share link...
                    </button>
                  )}
                </>
              )}

              {!props.readOnly && (
                <>
                  <div className="separator" />

                  {/* Dynamic Import Plugins */}
                  {props.importPlugins && props.importPlugins.length > 0 ? (
                    props.importPlugins.map((plugin) => (
                      <div key={plugin.format}>
                        <button
                          onClick={() =>
                            handleMenuItemClick(() => {
                              openImportPlugin(plugin.format)
                            })
                          }
                        >
                          {plugin.menuLabel}
                        </button>
                      </div>
                    ))
                  ) : (
                    <button onClick={() => handleMenuItemClick(openTypographDocument)}>
                      Open Typograph Document...
                    </button>
                  )}
                  {props.onOpenTypographFolder && (
                    <button
                      onClick={() => handleMenuItemClick(() => props.onOpenTypographFolder?.())}
                      title={
                        props.supportsFolderOpen === false
                          ? 'Requires a browser with the File System Access API'
                          : undefined
                      }
                      disabled={props.supportsFolderOpen === false}
                    >
                      Open Typograph Folder...
                    </button>
                  )}

                  {(props.onExportPreferences || props.onImportPreferences) && (
                    <div className="separator" />
                  )}
                  {props.onExportPreferences && (
                    <button
                      onClick={() => handleMenuItemClick(() => props.onExportPreferences?.())}
                    >
                      Export Preferences...
                    </button>
                  )}
                  {props.onImportPreferences && (
                    <button
                      onClick={() =>
                        handleMenuItemClick(() => {
                          preferencesFileInputRef.current?.click()
                        })
                      }
                    >
                      Import Preferences...
                    </button>
                  )}

                  <button
                    onClick={() => handleMenuItemClick(props.onPurge)}
                    className="danger"
                    style={{ marginTop: 8 }}
                  >
                    Clear All
                  </button>

                  {props.onStressTest && (
                    <button
                      onClick={() => handleMenuItemClick(props.onStressTest!)}
                      className="warning"
                      style={{ marginTop: 8, borderTop: '1px solid #eee' }}
                    >
                      ⚡ Stress Test (1k Nodes)
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {!props.readOnly && (
          <div
            className="menu-group"
            onMouseEnter={() => handleMouseEnter('edit')}
            onMouseLeave={handleMouseLeave}
          >
            <button
              className={`menu-btn ${activeMenu === 'edit' ? 'active' : ''}`}
              onClick={() => handleMenuClick('edit')}
            >
              Edit
            </button>
            {activeMenu === 'edit' && (
              <div className="dropdown">
                {isMobile && (
                  <div className="dropdown-header">
                    <span>Edit</span>
                    <button className="dropdown-close" onClick={closeMenu}>
                      ✕
                    </button>
                  </div>
                )}
                <button
                  onClick={() => handleMenuItemClick(props.onDelete)}
                  disabled={props.selectionCount === 0}
                >
                  Delete Selection
                </button>
                <button
                  onClick={() => handleMenuItemClick(props.onConnect)}
                  disabled={props.selectionCount !== 2}
                >
                  Connect Selected
                </button>
                {props.onGroup && (
                  <button
                    onClick={() => handleMenuItemClick(props.onGroup!)}
                    disabled={props.selectionCount === 0}
                  >
                    Group Selection
                  </button>
                )}
                {(props.onFindInDescription || props.onReplaceInDescription) && (
                  <div className="separator" />
                )}
                {props.onFindInDescription && (
                  <button
                    onClick={() => handleMenuItemClick(props.onFindInDescription!)}
                    disabled={!canFindInDescription}
                  >
                    Find in Description...
                  </button>
                )}
                {props.onReplaceInDescription && (
                  <button
                    onClick={() => handleMenuItemClick(props.onReplaceInDescription!)}
                    disabled={!canFindInDescription}
                  >
                    Replace in Description...
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div
          className="menu-group"
          onMouseEnter={() => handleMouseEnter('view')}
          onMouseLeave={handleMouseLeave}
        >
          <button
            className={`menu-btn ${activeMenu === 'view' ? 'active' : ''}`}
            onClick={() => handleMenuClick('view')}
          >
            View
          </button>
          {activeMenu === 'view' && (
            <div className="dropdown view-dropdown">
              {isMobile && (
                <div className="dropdown-header">
                  <span>View</span>
                  <button className="dropdown-close" onClick={closeMenu}>
                    ✕
                  </button>
                </div>
              )}

              <div className="view-subpanel view-subpanel-display">
                <div className="view-subpanel-title">Display</div>
                <MenuToggle
                  id="toggle-minimap"
                  label="Minimap"
                  icon={<i className="fa-solid fa-map" />}
                  value={props.showMinimap}
                  onChange={(_) => handleMenuItemClick(() => props.onToggleMinimap())}
                  variant="prominent"
                />
                {props.onToggleHideUnlinked && (
                  <MenuToggle
                    id="toggle-hide-unlinked"
                    label="Hide Unlinked Nodes"
                    icon={<i className="fa-solid fa-eye-slash" />}
                    value={props.hideUnlinked ?? false}
                    onChange={(_) => handleMenuItemClick(() => props.onToggleHideUnlinked!())}
                    variant="prominent"
                  />
                )}
                {props.onOpenAdvancedSettings && (
                  <button
                    className="dropdown-item advanced-settings-menu-item"
                    onClick={() =>
                      handleMenuItemClick(() => props.onOpenAdvancedSettings?.('view'))
                    }
                  >
                    <i className="fa-solid fa-sliders" aria-hidden="true" />
                    <span>Advanced View Settings</span>
                  </button>
                )}
              </div>

              <div className="view-subpanel view-subpanel-layout">
                {!props.readOnly && (
                  <>
                    <div className="view-subpanel-title">Layout</div>
                    <div className="layout-settings-container" onClick={(e) => e.stopPropagation()}>
                      <LayoutSettings
                        algorithm={props.layoutAlgorithm}
                        direction={props.layoutDirection}
                        edgeRouting={props.edgeRouting}
                        nodeSpacing={props.nodeSpacing}
                        layerSpacing={props.layerSpacing}
                        nodeCount={props.nodeCount}
                        onAlgorithmChange={props.onLayoutAlgorithmChange}
                        onDirectionChange={props.onLayoutDirectionChange}
                        onEdgeRoutingChange={props.onEdgeRoutingChange}
                        onNodeSpacingChange={props.onNodeSpacingChange}
                        onLayerSpacingChange={props.onLayerSpacingChange}
                        autoLayoutOnGroup={props.autoLayoutOnGroup}
                        onAutoLayoutOnGroupChange={props.onAutoLayoutOnGroupChange}
                        onApplyLayout={() => handleMenuItemClick(props.onLayout)}
                        compact={isMobile}
                      />
                    </div>
                  </>
                )}
                <button
                  className="btn-secondary fit-view-btn"
                  onClick={() => handleMenuItemClick(props.onFit)}
                  style={{ minHeight: '48px' }}
                >
                  <i className="fa-solid fa-expand btn-icon-left" />
                  <span className="btn-text">Fit View</span>
                </button>
              </div>

              {!props.readOnly && (
                <div className="view-subpanel view-subpanel-appearance">
                  <div className="view-subpanel-title">Appearance</div>
                  <SettingSelect
                    label="Theme"
                    value={props.theme}
                    onChange={(e) => props.onThemeChange(e.target.value as TTheme)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {themeOptions.map((themeOption) => (
                      <option key={themeOption.id} value={themeOption.id}>
                        {themeOption.label}
                      </option>
                    ))}
                  </SettingSelect>
                  <SettingSelect
                    label="Background"
                    value={props.background}
                    onChange={(e) => props.onBackgroundChange(e.target.value as TBackgroundPattern)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <option value="dots">Dots</option>
                    <option value="lines">Lines</option>
                    <option value="cross">Cross</option>
                    <option value="none">None</option>
                  </SettingSelect>
                </div>
              )}

              <div className="view-dropdown-spacer" aria-hidden="true" />
            </div>
          )}
        </div>

        {!props.readOnly && (
          <div
            className="menu-group"
            onMouseEnter={() => handleMouseEnter('history')}
            onMouseLeave={handleMouseLeave}
          >
            <button
              className={`menu-btn ${activeMenu === 'history' ? 'active' : ''}`}
              onClick={() => handleMenuClick('history')}
            >
              History
            </button>
            {activeMenu === 'history' && (
              <div className="dropdown">
                {isMobile && (
                  <div className="dropdown-header">
                    <span>History</span>
                    <button className="dropdown-close" onClick={closeMenu}>
                      ✕
                    </button>
                  </div>
                )}
                <button onClick={() => handleMenuItemClick(props.onUndo)}>Undo</button>
                <button onClick={() => handleMenuItemClick(props.onRedo)}>Redo</button>
                <div className="separator" />
                <button onClick={() => handleMenuItemClick(props.onShowHistory)}>
                  Event Log...
                </button>
              </div>
            )}
          </div>
        )}

        {!props.readOnly && (
          <div
            className="menu-group"
            onMouseEnter={() => handleMouseEnter('insert')}
            onMouseLeave={handleMouseLeave}
          >
            <button
              className={`menu-btn ${activeMenu === 'insert' ? 'active' : ''}`}
              onClick={() => handleMenuClick('insert')}
            >
              Insert
            </button>
            {activeMenu === 'insert' && (
              <div className="dropdown insert-dropdown">
                {isMobile && (
                  <div className="dropdown-header">
                    <span>Insert Node</span>
                    <button className="dropdown-close" onClick={closeMenu}>
                      ✕
                    </button>
                  </div>
                )}
                <button
                  className="dropdown-item"
                  onClick={() => handleMenuItemClick(props.onInsertGraph || (() => {}))}
                  style={{ fontWeight: 600, borderBottom: '1px solid var(--border)' }}
                >
                  <span
                    style={{
                      marginRight: 8,
                      width: 16,
                      display: 'inline-block',
                      textAlign: 'center',
                    }}
                  >
                    <i className="fa-solid fa-diagram-project" />
                  </span>
                  Referenced Graph...
                </button>
                {quickTypes.map((t) => (
                  <button
                    key={t.type}
                    className="dropdown-item"
                    onClick={() => handleMenuItemClick(() => props.onAddNode(t.type))}
                  >
                    <span
                      style={{
                        marginRight: 8,
                        width: 16,
                        display: 'inline-block',
                        textAlign: 'center',
                      }}
                    >
                      {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '🔹'}
                    </span>
                    {t.label}
                  </button>
                ))}

                <div className="separator" />

                <div
                  className="section-label"
                  style={{ padding: '0 16px', fontSize: 11, marginBottom: 4 }}
                >
                  Add Type
                </div>

                <div className="search-container">
                  <input
                    className="menu-search"
                    placeholder="Find type..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    autoFocus={!isMobile}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>

                {filter && (
                  <div className="filtered-list">
                    {otherTypes.map((t) => (
                      <button
                        key={t.type}
                        onClick={() => handleMenuItemClick(() => props.onAddNode(t.type))}
                      >
                        <span
                          style={{
                            marginRight: 8,
                            width: 16,
                            display: 'inline-block',
                            textAlign: 'center',
                          }}
                        >
                          {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '🔹'}
                        </span>
                        {t.label}
                      </button>
                    ))}
                    {otherTypes.length === 0 && <div className="no-results">No matches</div>}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="menu-utilities">
        <div className="global-search-container">
          <i className="fa-solid fa-search search-icon" aria-hidden="true" />
          <input
            className="global-search-input"
            aria-label="Search nodes"
            placeholder="Search..."
            value={props.filterText || ''}
            onChange={(e) => props.onFilterChange?.(e.target.value)}
          />
          {props.filterText && (
            <button
              className="search-clear-btn"
              aria-label="Clear node search"
              onClick={() => props.onFilterChange?.('')}
            >
              ✕
            </button>
          )}
        </div>

        <div className="toolbar-actions">
          {props.statusIndicator}
          {!props.readOnly && props.selectionCount === 2 && (
            <button className="action-btn primary" onClick={props.onConnect}>
              Connect Nodes
            </button>
          )}
          {!props.readOnly && props.selectionCount >= 2 && props.onGroup && (
            <button className="action-btn secondary" onClick={props.onGroup}>
              Group Nodes
            </button>
          )}
          {!props.readOnly && props.selectionCount > 0 && !props.hideDeleteAction && (
            <button className="action-btn" onClick={props.onDelete}>
              Delete ({props.selectionCount})
            </button>
          )}
          {!props.readOnly && props.onOpenAdvancedSettings && (
            <button
              className="action-btn settings-btn toolbar-settings-btn"
              onClick={() => props.onOpenAdvancedSettings?.('view')}
              title="Open advanced view settings"
              aria-label="Open advanced settings"
            >
              <i className="fa-solid fa-sliders" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {!props.readOnly && !props.onOpenTypographDocument && (
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: 'none' }}
          accept=".json,.typograph.json,.typograph-types.json"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              props.onImportJSON(Array.from(e.target.files))
              e.target.value = ''
            }
          }}
        />
      )}

      {!props.readOnly && props.onImportPreferences && (
        <input
          type="file"
          ref={preferencesFileInputRef}
          style={{ display: 'none' }}
          accept=".json"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.onImportPreferences?.(e.target.files[0])
              e.target.value = ''
            }
          }}
        />
      )}

      {/* Persistent File Inputs for Plugins (non-json; json uses showOpenFilePicker) */}
      {!props.readOnly &&
        props.importPlugins
          ?.filter((plugin) => !(plugin.format === 'json' && props.onOpenTypographDocument))
          .map((plugin) => (
            <input
              key={plugin.format}
              ref={(el) => {
                importFileInputRefs.current[plugin.format] = el
              }}
              type="file"
              accept={plugin.extensions.join(',')}
              multiple={plugin.format === 'json'}
              onChange={handleImportFileChange(plugin.format)}
              style={{ display: 'none' }}
            />
          ))}

      <style>{`
        .top-menu {
          display: flex;
          align-items: center;
          justify-content: flex-start;
          background: var(--panel, #fff);
          border-bottom: 1px solid var(--muted, #ddd);
          padding: 0 16px;
          height: 48px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
          position: sticky;
          top: 0;
          z-index: 3000; /* High z-index to stay above canvas and right panel */
          white-space: nowrap; /* Prevent wrapping */
        }

        .menu-utilities {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            margin-left: auto;
            flex-shrink: 0;
        }
        
        .global-search-container {
            display: flex;
            align-items: center;
            background: var(--bg, #f3f4f6);
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 8px;
            padding: 4px 8px;
            margin: 0;
            width: 200px;
            transition: all 0.2s ease;
        }
        
        .global-search-container:focus-within {
             background: var(--panel, white);
             border-color: var(--accent, #3b82f6);
             width: 260px;
             box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
        }
        
        .global-search-input {
            border: none;
            background: transparent;
            font-size: 13px;
            color: var(--ink, #333);
            width: 100%;
            margin-left: 6px;
            outline: none;
        }
        
        .search-icon {
            color: var(--muted, #9ca3af);
            font-size: 13px;
        }
        
        .search-clear-btn {
            background: none;
            border: none;
            color: var(--muted, #9ca3af);
            cursor: pointer;
            font-size: 14px;
            padding: 0 2px;
            display: flex;
            align-items: center;
        }
        .search-clear-btn:hover {
            color: var(--ink, #333);
        }
        /* Hide scrollbar for cleaner look */
        .top-menu::-webkit-scrollbar {
            display: none;
        }
        .top-menu {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
        .menu-bar {
          display: flex;
          gap: 4px;
        }
        .menu-group {
          position: relative;
          height: 100%;
          display: flex;
          align-items: center;
        }
        .menu-btn {
          background: none;
          border: 1px solid transparent;
          padding: 8px 12px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          color: var(--ink, #333);
          height: 32px;
          display: flex;
          align-items: center;
          transition: all 0.15s ease;
        }
        .menu-btn:hover {
          background: var(--bg, #f0f0f0);
        }
        .menu-btn.active {
          background: var(--icon-button-active-bg, var(--accent-soft, rgba(0, 0, 0, 0.08)));
          color: var(--icon-button-active-ink, var(--accent, #16a34a));
          border-color: var(--icon-button-active-border, var(--accent, #16a34a));
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
        }
        .dropdown {
          position: absolute;
          top: 100%;
          left: 0;
          background: var(--panel, #fff);
          border: 1px solid var(--muted, #ddd);
          border-radius: 4px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          min-width: 320px;
          max-width: 400px;
          padding: 4px 0;
          display: flex;
          flex-direction: column;
          z-index: 1000;
          overflow-x: hidden;
          overflow-y: auto;
        }
        
        button.menu-action-btn .btn-icon-left {
            font-size: 14px;
            opacity: 0.9;
            width: 18px;
            text-align: center;
            flex-shrink: 0;
            color: inherit;
        }
        
        button.menu-action-btn .btn-text {
            flex: 1;
        }
        
        button.menu-action-btn .btn-icon-left {
            font-size: 14px;
            opacity: 0.9;
            width: 18px;
            text-align: center;
            flex-shrink: 0;
            color: inherit;
        }
        
        button.menu-action-btn .btn-text {
            flex: 1;
        }

        /* Mobile specific adjustments */
        @media (max-width: 768px) {
            .dropdown {
                width: 100vw !important;
                max-width: none !important;
                left: 0;
                right: 0;
                border-radius: 0 0 20px 20px;
                margin: 0;
                box-sizing: border-box;
            }
            
            .view-dropdown button.menu-action-btn,
            button.menu-action-btn.fit-view-btn {
                width: calc(100% - 32px); /* Full width minus padding */
                margin: 4px 16px;
                background: var(--btn-bg) !important;
                color: var(--btn-ink) !important;
                border: 1px solid var(--border) !important;
            }
        }

        /* Mobile overlay for dismissing menus */
        .menu-overlay {
            display: none;
        }
        
        /* Dropdown header for mobile */
        .dropdown-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16px 20px;
            font-size: 20px;
            font-weight: 700;
            color: white;
            border-bottom: 1px solid rgba(255,255,255,0.1);
            background: #18181b;
            position: sticky;
            top: 0;
            z-index: 10;
            order: -1; /* Ensure it stays at the top */
        }

        .dropdown .apply-layout-btn {
            background: var(--accent, #16a34a) !important;
            color: white !important;
        }

        /* Explicit styling for Fit View button on mobile to ensure visibility */
        .view-dropdown button.menu-action-btn,
        button.fit-view-btn { /* Removed menu-action-btn requirement */
            width: calc(100% - 32px) !important;
            margin: 8px 16px !important;
            background: var(--panel, #ffffff) !important;
            color: var(--ink, #374151) !important;
            border: 1px solid var(--border, #d1d5db) !important;
            border-radius: 10px !important;
            min-height: 48px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            box-shadow: 0 1px 2px rgba(0,0,0,0.05) !important;
        }
        
        button.fit-view-btn:active {
            background: var(--bg-subtle, #f3f4f6) !important;
            transform: scale(0.98);
        }
        
        /* Minimap Toggle Button - Desktop Styles */
        .minimap-toggle {
          display: flex !important;
          align-items: center;
          justify-content: space-between;
          padding: 12px 16px !important;
          background: linear-gradient(to bottom, #f8f9fa, #ffffff) !important;
          border: 2px solid #d1d5db !important;
          border-radius: 10px !important;
          margin: 4px 8px !important;
          font-weight: 600 !important;
          color: #374151 !important;
          transition: all 0.2s ease !important;
          box-shadow: 0 1px 3px rgba(0,0,0,0.05) !important;
          text-align: left;
          width: calc(100% - 16px) !important;
          cursor: pointer;
          box-sizing: border-box !important;
        }
        
        .minimap-toggle:hover {
          background: linear-gradient(to bottom, #ffffff, #f8f9fa) !important;
          border-color: #9ca3af !important;
          transform: translateY(-1px) !important;
          box-shadow: 0 2px 6px rgba(0,0,0,0.08) !important;
        }
        
        .minimap-toggle.active {
          background: linear-gradient(to bottom, #1f2937, #111827) !important;
          border-color: #374151 !important;
          color: #ffffff !important;
        }
        
        .minimap-toggle.active:hover {
          background: linear-gradient(to bottom, #111827, #1f2937) !important;
          border-color: #4b5563 !important;
        }
        
        .minimap-toggle.active .minimap-icon {
          color: #10b981 !important;
        }
        
        .minimap-icon {
          font-size: 16px;
          margin-right: 10px;
          display: inline-flex;
          align-items: center;
          color: #666;
        }
        
        .minimap-label {
          flex: 1;
          font-size: 14px;
        }
        
        /* Pill Toggle Switch */
        .pill-toggle {
          width: 44px;
          height: 24px;
          background: #cbd5e0;
          border-radius: 12px;
          position: relative;
          transition: background 0.3s ease;
          flex-shrink: 0;
        }
        
        .minimap-toggle.active .pill-toggle {
          background: #10b981;
        }
        
        .pill-knob {
          width: 20px;
          height: 20px;
          background: white;
          border-radius: 50%;
          position: absolute;
          top: 2px;
          left: 2px;
          transition: transform 0.3s ease;
          box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        }
        
        .pill-knob.on {
          transform: translateX(20px);
        }
        
        @media (max-width: 768px) {
            .top-menu {
                overflow-x: auto;
            }

            .menu-bar,
            .menu-btn,
            .toolbar-actions {
                flex-shrink: 0;
            }

            .menu-utilities {
                position: sticky;
                right: 0;
                z-index: 3001;
                padding-left: 8px;
                background: var(--panel, #fff);
                box-shadow: -8px 0 10px -10px rgba(0, 0, 0, 0.45);
            }

            .global-search-input {
                font-size: 16px;
            }
            
            .top-menu.menu-open {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                z-index: 3000;
            }
            
            .menu-overlay {
                display: block;
                position: fixed;
                top: 48px;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0,0,0,0.4);
                z-index: 999;
                backdrop-filter: blur(4px);
                -webkit-backdrop-filter: blur(4px);
            }
            
            .dropdown {
                position: fixed;
                top: 48px;
                left: 0;
                right: 0;
                bottom: auto;
                max-height: calc(100vh - 48px - 70px);
                margin-top: 0;
                width: 100%;
                border-radius: 0 0 20px 20px;
                border: none;
                overflow-y: auto;
                background: var(--panel, #ffffff);
                box-shadow: 
                    0 8px 30px rgba(0,0,0,0.12),
                    0 4px 8px rgba(0,0,0,0.06);
                z-index: 1001;
                padding-bottom: 16px;
                white-space: normal;
            }
            
            .dropdown-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 16px 20px;
                background: var(--bg, #f8f9fa);
                border-bottom: 1px solid var(--muted, rgba(0,0,0,0.1));
                position: sticky;
                top: 0;
                z-index: 1;
            }
            
            .dropdown-header span {
                font-weight: 700;
                font-size: 18px;
                color: var(--ink, #1a1a2e);
                letter-spacing: -0.3px;
            }
            
            .dropdown-close {
                width: 36px !important;
                min-width: 36px !important;
                max-width: 36px !important;
                height: 36px !important;
                border-radius: 10px !important;
                border: none !important;
                background: var(--accent-soft, rgba(0,0,0,0.06)) !important;
                color: var(--muted, #555) !important;
                font-size: 18px !important;
                font-weight: 400 !important;
                cursor: pointer !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                box-shadow: none !important;
                padding: 0 !important;
                flex-shrink: 0 !important;
                transition: all 0.2s ease !important;
            }
            
            .dropdown-close:hover {
                background: var(--bg, rgba(0,0,0,0.1)) !important;
            }
            
            .dropdown-close:active {
                background: var(--accent-soft, rgba(0,0,0,0.15)) !important;
                transform: scale(0.92) !important;
            }
            
            .dropdown button:not(.dropdown-close):not(.advanced-toggle):not(.apply-layout-btn):not(.minimap-toggle), 
            .dropdown-item {
                padding: 14px 20px;
                font-size: 16px;
                font-weight: 500;
                color: var(--ink, #18181b);
                border: none;
                border-radius: 0;
                min-height: 52px;
                display: flex;
                align-items: center;
                margin: 0 12px;
                border-radius: 12px;
                transition: background 0.15s ease;
                white-space: normal;
            }
            
            /* Mobile Minimap Toggle */
            .minimap-toggle {
                min-height: 56px !important;
                padding: 14px 20px !important;
                margin: 4px 12px !important;
                font-size: 16px !important;
                box-shadow: 0 2px 8px rgba(0,0,0,0.08) !important;
                background: var(--panel, #ffffff) !important;
                border: 2px solid var(--border, #d1d5db) !important;
                border-radius: 12px !important;
                width: calc(100% - 24px) !important;
                box-sizing: border-box !important;
            }
            
            .minimap-toggle:hover {
                background: linear-gradient(to bottom, #ffffff, #f8f9fa) !important;
                border-color: #9ca3af !important;
            }
            
            .minimap-toggle:active {
                transform: scale(0.98) !important;
            }
            
            .minimap-toggle.active {
                background: linear-gradient(to bottom, #1f2937, #111827) !important;
                border-color: #374151 !important;
                color: #ffffff !important;
            }
            
            .minimap-toggle.active:hover {
                background: linear-gradient(to bottom, #111827, #1f2937) !important;
                border-color: #4b5563 !important;
            }
            
            .minimap-toggle.active .minimap-icon {
                color: #10b981 !important;
            }
            
            .minimap-toggle .minimap-icon {
                font-size: 20px !important;
                margin-right: 12px !important;
            }
            
            .minimap-toggle .minimap-label {
                font-size: 16px !important;
                font-weight: 500 !important;
            }
            
            .minimap-toggle .pill-toggle {
                width: 48px !important;
                height: 28px !important;
            }
            
            .minimap-toggle .pill-knob {
                width: 24px !important;
                height: 24px !important;
            }
            
            .minimap-toggle .pill-knob.on {
                transform: translateX(20px) !important;
            }
            
            .dropdown button:not(.dropdown-close):not(.advanced-toggle):not(.apply-layout-btn):not(.minimap-toggle):hover,
            .dropdown-item:hover {
                background: var(--accent-soft, rgba(0,0,0,0.04));
            }
            
            .dropdown button:not(.dropdown-close):not(.advanced-toggle):not(.apply-layout-btn):not(.minimap-toggle):active,
            .dropdown-item:active {
                background: var(--accent-soft, rgba(0,0,0,0.08));
            }
            
            .separator {
                height: 1px;
                background: linear-gradient(to right, transparent, var(--muted, rgba(0,0,0,0.08)), transparent);
                margin: 8px 20px;
            }
            
            .section-label {
                padding: 20px 20px 8px;
                font-size: 11px;
                font-weight: 700;
                color: var(--muted, #6b7280);
                text-transform: uppercase;
                letter-spacing: 0.8px;
                background: none;
                border: none;
            }
            
            .menu-group {
                position: static;
            }
            
            .view-dropdown {
                min-width: 100%;
                max-height: calc(100vh - 48px - 70px);
                padding-top: 0 !important; /* Fix gap caused by global rule */
                padding-bottom: 18px !important;
            }

            .view-subpanel {
                margin: 8px 10px 0;
                padding: 10px 10px 14px;
                border-radius: 14px;
            }

            .view-subpanel-layout {
                padding-bottom: 20px;
            }

            .view-dropdown-spacer {
                height: 18px;
            }
            
            .menu-btn {
                padding: 8px 4px;
                font-size: 14px;
            }
            
            /* Layout settings container in mobile */
            .layout-settings-container {
                padding: 0 0 4px;
            }
            
            /* Override for Apply Layout button */
            /* Override for Apply Layout button removed */
            
            /* Custom scrollbar for mobile dropdown */
            .dropdown::-webkit-scrollbar {
                width: 4px;
            }
            
            .dropdown::-webkit-scrollbar-track {
                background: transparent;
            }
            
            .dropdown::-webkit-scrollbar-thumb {
                background: rgba(0,0,0,0.15);
                border-radius: 4px;
            }
            
            /* Minimap Toggle visibility managed by component */
            .minimap-toggle {
               /* Clean up */
            }
        }

        @media (max-width: 480px) {
            .top-menu {
                justify-content: flex-start;
                gap: 4px;
                padding: 0 6px;
                overflow-x: visible;
            }

            .menu-bar {
                gap: 0;
            }

            .menu-btn {
                padding-inline: 5px;
                font-size: 13px;
            }

            .global-search-container {
                position: relative;
                flex: 0 0 38px;
                justify-content: center;
                width: 38px;
                margin: 0;
                padding: 4px 6px;
            }

            .global-search-input {
                position: absolute;
                width: 24px;
                margin: 0;
                opacity: 0;
                cursor: text;
            }

            .global-search-container:focus-within {
                position: absolute;
                right: 46px;
                left: 6px;
                z-index: 3002;
                justify-content: flex-start;
                width: auto;
                padding-inline: 9px;
            }

            .global-search-container:focus-within .global-search-input {
                position: static;
                width: 100%;
                margin-left: 6px;
                opacity: 1;
            }

            .toolbar-actions {
                gap: 0;
            }
        }
        .dropdown button:not(.apply-layout-btn):not(.btn-secondary):not(.advanced-toggle), .dropdown-item {
          background: none;
          border: none;
          text-align: left;
          padding: 8px 8px;
          cursor: pointer;
          color: var(--ink, #333);
          font-size: 14px;
          display: block;
          width: 100%;
          box-sizing: border-box;
        }
        
        .dropdown button:not(.apply-layout-btn):not(.minimap-toggle):not(.btn-secondary):not(.advanced-toggle), .dropdown-item {
          background: none;
          border: none;
          text-align: left;
          padding: 8px 8px;
          cursor: pointer;
          color: var(--ink, #333);
          font-size: 14px;
          display: block;
          width: 100%;
          box-sizing: border-box;
        }
        .dropdown button:not(.apply-layout-btn):not(.minimap-toggle):not(.btn-secondary):hover, .dropdown-item:hover {
          background: var(--bg, #f5f5f5);
        }
        .advanced-settings-menu-item {
          display: flex !important;
          align-items: center;
          gap: 8px;
          margin: 0 !important;
          padding: 8px 5px !important;
          border-radius: 10px !important;
        }
        .advanced-settings-menu-item i {
          width: 16px;
          text-align: center;
          color: inherit;
        }
        .dropdown button:not(.apply-layout-btn):not(.minimap-toggle):not(.btn-secondary):disabled {
          color: var(--muted, #aaa);
          cursor: default;
        }
        .dropdown button.danger {
          color: #d32f2f;
        }
        .separator {
          height: 1px;
          background: var(--border, #eee);
          margin: 4px 0;
        }
        .section-label {
          padding: 4px 16px;
          font-size: 11px;
          font-weight: 600;
          color: var(--muted, #888);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        
        /* Desktop dropdown polish - only on larger screens */
        @media (min-width: 769px) {
          .dropdown {
            border-radius: 12px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.12), 0 1px 4px rgba(0,0,0,0.08);
            border: 1px solid rgba(0,0,0,0.06);
            backdrop-filter: blur(8px);
            border: 1px solid rgba(0,0,0,0.06);
            backdrop-filter: blur(8px);
            background: var(--panel, #ffffff);
          }
        }
        
        .view-dropdown {
          padding: 10px 0 20px;
        }

        .view-subpanel {
          margin: 8px 12px 0;
          padding: 10px 10px 10px;
          border-radius: 12px;
          border: 1px solid var(--border, #e4e4e7);
          background: var(--bg-subtle, #f8fafc);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .view-subpanel:last-child {
          margin-bottom: 8px;
        }

        .view-subpanel-layout {
          padding-bottom: 5px;
        }

        .view-dropdown-spacer {
          height: 14px;
          flex: 0 0 auto;
        }

        .view-subpanel-title {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted, #64748b);
          padding: 0 2px;
        }
        
        /* Layout settings in desktop dropdown */
        .layout-settings-container {
          padding: 0 0 4px;
        }
        
        .layout-settings-container .setting-group {
          margin-bottom: 2px;
        }
        
        .layout-settings-container .setting-label {
          font-size: 11px;
          font-weight: 600;
          color: var(--muted, #6b7280);
          text-transform: uppercase;
          letter-spacing: 0;
          margin-bottom: 6px;
        }
        
        .layout-settings-container .setting-description {
          font-size: 12px;
          color: var(--muted, #9ca3af);
          margin-top: 4px;
        }
        .view-dropdown {
          min-width: 280px;
          max-height: 80vh;
          overflow-y: auto;
          padding-bottom: 18px;
        }
        .search-container {
            padding: 4px 8px;
        }
        .menu-search {
            width: 100%;
            padding: 6px;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 13px;
            box-sizing: border-box;
        }
        .menu-search:focus {
            outline: none;
            border-color: #0d47a1;
        }
        .filtered-list {
            max-height: 200px;
            overflow-y: auto;
            border-top: 1px solid #eee;
        }
        .no-results {
            padding: 8px 16px;
            color: #999;
            font-size: 13px;
            font-style: italic;
        }
        .toolbar-actions {
          display: flex;
          gap: 8px;
          align-items: center;
          z-index: 3000;
        }
        .action-btn {
          padding: 6px 12px;
          border-radius: 4px;
          border: 1px solid var(--border, #ddd);
          background: var(--btn-bg, #fff);
          color: var(--btn-ink, #333);
          cursor: pointer;
          font-size: 13px;
        }
        .action-btn.settings-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .action-btn.settings-btn i {
          font-size: 13px;
          color: inherit;
        }
        .action-btn.toolbar-settings-btn {
          width: 34px;
          height: 34px;
          padding: 0;
          justify-content: center;
        }
        .action-btn.primary {
          background: #0d47a1;
          color: white;
          border: none;
        }
        .action-btn:hover {
          background: var(--bg, #f5f5f5);
        }
        .action-btn.primary:hover {
          background: #1565c0;
        }
        .action-btn.secondary {
          background: #8b5cf6;
          color: white;
          border: none;
        }
        .action-btn.secondary:hover {
          background: #7c3aed;
        }
      `}</style>
    </div>
  )
}
