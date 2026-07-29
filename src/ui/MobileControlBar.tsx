import { useReactFlow } from '@xyflow/react'
import { useState, useRef, useEffect, useMemo, useCallback } from 'react'

import { getQuickActionTypes } from './utils/quickActionTypes'

import type { PanelMode } from './RightPanel'

interface NodeType {
  type: string
  label: string
  icon?: string
}

interface Props {
  nodeTypes: NodeType[]
  quickActionTypeIds?: string[]
  onAddNode: (type: string) => void
  onDeleteSelected?: () => void
  onInsertGraphRefLinked?: () => void
  selectionCount?: number
  panelMode?: PanelMode
  onPanelModeChange?: (mode: PanelMode) => void
  linkMode?: boolean
  onConnect?: () => void
  groupMode?: boolean
  onGroup?: () => void
  /** When true, only View Docs + Fit View remain (remote share / read-only). */
  readOnly?: boolean
  /** Opens the fullscreen document preview for the selected node (read-only). */
  onViewSelectedDocs?: () => void
}

export function MobileControlBar({
  nodeTypes,
  quickActionTypeIds,
  onAddNode,
  onDeleteSelected,
  onInsertGraphRefLinked,
  selectionCount = 0,
  panelMode: _panelMode = 'hidden',
  onPanelModeChange,
  linkMode = false,
  onConnect,
  groupMode = false,
  onGroup,
  readOnly = false,
  onViewSelectedDocs,
}: Props) {
  const { fitView } = useReactFlow()
  const [activeMenu, setActiveMenu] = useState<'panel' | 'actions' | null>(null)
  const [showNodeTypes, setShowNodeTypes] = useState(false)
  const [filter, setFilter] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const blurSearchInput = useCallback(() => searchInputRef.current?.blur(), [])

  // Close menus on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveMenu(null)
        setShowNodeTypes(false)
        setFilter('')
        setSearchFocused(false)
        blurSearchInput()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [blurSearchInput])

  const toggleMenu = (menu: 'panel' | 'actions') => {
    setActiveMenu(activeMenu === menu ? null : menu)
    setShowNodeTypes(false)
    setFilter('')
    setSearchFocused(false)
  }

  const handleBack = () => {
    if (searchFocused || filter) {
      setSearchFocused(false)
      setFilter('')
    } else {
      setShowNodeTypes(false)
    }
  }

  const quickTypes = getQuickActionTypes(nodeTypes, quickActionTypeIds)

  // Filter node types for search
  const filteredTypes = useMemo(() => {
    if (!filter) return nodeTypes
    const lower = filter.toLowerCase()
    return nodeTypes.filter(
      (t) => t.label.toLowerCase().includes(lower) || t.type.toLowerCase().includes(lower)
    )
  }, [nodeTypes, filter])

  return (
    <div className="mobile-control-bar" ref={containerRef}>
      <div className="mobile-control-buttons">
        {/* Read-only: open fullscreen preview for the selected node (not the editor panel). */}
        {readOnly ? (
          <button
            className="mobile-circle-btn"
            onClick={() => onViewSelectedDocs?.()}
            disabled={!onViewSelectedDocs || selectionCount !== 1}
            title={selectionCount === 1 ? 'View Docs' : 'Select a node to view its document'}
            aria-label={selectionCount === 1 ? 'View Docs' : 'Select a node to view its document'}
          >
            <i className="fa-solid fa-book-open" style={{ fontSize: '20px' }} />
          </button>
        ) : (
          <div className="mobile-btn-container">
            {activeMenu === 'panel' && onPanelModeChange && (
              <div className="mobile-menu-upward">
                <button
                  className="mobile-menu-btn"
                  onClick={() => {
                    onPanelModeChange('hidden')
                    setActiveMenu(null)
                  }}
                >
                  <i className="fa-solid fa-xmark" />
                  <span className="menu-label">Hide</span>
                </button>
                <button
                  className="mobile-menu-btn"
                  onClick={() => {
                    onPanelModeChange('half')
                    setActiveMenu(null)
                  }}
                >
                  <i className="fa-solid fa-table-columns" />
                  <span className="menu-label">Half</span>
                </button>
                <button
                  className="mobile-menu-btn"
                  onClick={() => {
                    onPanelModeChange('full')
                    setActiveMenu(null)
                  }}
                >
                  <span className="menu-icon-box" />
                  <span className="menu-label">Full</span>
                </button>
                <div className="mobile-menu-label">Doc Panel</div>
              </div>
            )}
            <button
              className={`mobile-circle-btn ${activeMenu === 'panel' ? 'active' : ''}`}
              onClick={() => toggleMenu('panel')}
              title="Doc Panel"
            >
              <i className="fa-solid fa-file-lines" style={{ fontSize: '20px' }} />
            </button>
          </div>
        )}

        {/* Fit View Button - Direct action, no menu */}
        <button
          className="mobile-circle-btn"
          onClick={() => void fitView({ padding: 0.2 })}
          title="Fit View"
        >
          <i className="fa-solid fa-expand" style={{ fontSize: '20px' }} />
        </button>

        {/* Edit actions — hidden in read-only / remote share sessions */}
        {!readOnly && (
          <div className="mobile-btn-container">
            {activeMenu === 'actions' && !showNodeTypes && (
              <div className="mobile-menu-upward">
                {selectionCount > 0 && onDeleteSelected && (
                  <button
                    className="mobile-menu-btn danger"
                    onClick={() => {
                      onDeleteSelected()
                      setActiveMenu(null)
                    }}
                  >
                    <i className="fa-solid fa-trash" />
                    <span className="menu-label">Delete ({selectionCount})</span>
                  </button>
                )}

                {(selectionCount === 0 || linkMode) && onConnect && (
                  <button
                    className={`mobile-menu-btn ${linkMode ? 'active' : ''}`}
                    onClick={() => {
                      onConnect()
                      setActiveMenu(null)
                    }}
                    title={linkMode ? 'Exit Link Mode' : 'Enter Link Mode to connect nodes'}
                  >
                    <i className="fa-solid fa-link" />
                    <span className="menu-label">{linkMode ? '✓ Link Mode' : 'Link Mode'}</span>
                  </button>
                )}

                {onGroup && (
                  <button
                    className={`mobile-menu-btn ${groupMode ? 'active' : ''}`}
                    onClick={() => {
                      onGroup()
                      setActiveMenu(null)
                    }}
                    title={groupMode ? 'Exit Group Mode' : 'Group Selection'}
                  >
                    <i className="fa-regular fa-object-group" />
                    <span className="menu-label">
                      {groupMode
                        ? '✓ Group Mode'
                        : selectionCount >= 2
                          ? 'Group Selection'
                          : 'Group Mode'}
                    </span>
                  </button>
                )}

                <button className="mobile-menu-btn" onClick={() => setShowNodeTypes(true)}>
                  <i className="fa-solid fa-plus" />
                  <span className="menu-label">New Node</span>
                </button>
              </div>
            )}
            {activeMenu === 'actions' && showNodeTypes && (
              <div className="mobile-menu-upward">
                {/* Search input - FIRST in DOM = BOTTOM visually (column-reverse) */}
                <div className="mobile-search-container">
                  <i className="fa-solid fa-magnifying-glass" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    placeholder="Search types..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => !filter && setSearchFocused(false)}
                    className="mobile-search-input"
                  />
                </div>

                {/* Search results - appear above search */}
                {filter &&
                  filteredTypes.slice(0, 5).map((t) => (
                    <button
                      key={t.type}
                      className="mobile-menu-btn"
                      onClick={() => {
                        onAddNode(t.type)
                        setActiveMenu(null)
                        setShowNodeTypes(false)
                        setFilter('')
                        blurSearchInput()
                      }}
                    >
                      <span className="menu-icon">
                        {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                      </span>
                      <span className="menu-label">{t.label}</span>
                    </button>
                  ))}
                {filter && filteredTypes.length === 0 && (
                  <div className="mobile-no-results">No matching types</div>
                )}

                {/* Quick type buttons - hide when search focused */}
                {!searchFocused &&
                  !filter &&
                  selectionCount === 1 &&
                  onInsertGraphRefLinked &&
                  !linkMode &&
                  !groupMode && (
                    <button
                      className="mobile-menu-btn"
                      onClick={() => {
                        onInsertGraphRefLinked()
                        setActiveMenu(null)
                        setShowNodeTypes(false)
                        setFilter('')
                        blurSearchInput()
                      }}
                      title="Referenced Graph"
                    >
                      <span className="menu-icon">
                        <i className="fa-solid fa-diagram-project" />
                      </span>
                      <span className="menu-label">Referenced Graph</span>
                    </button>
                  )}

                {!searchFocused &&
                  !filter &&
                  quickTypes.map((t) => (
                    <button
                      key={t.type}
                      className="mobile-menu-btn"
                      onClick={() => {
                        onAddNode(t.type)
                        setActiveMenu(null)
                        setShowNodeTypes(false)
                        blurSearchInput()
                      }}
                    >
                      <span className="menu-icon">
                        {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                      </span>
                      <span className="menu-label">{t.label}</span>
                    </button>
                  ))}

                {/* Back button - LAST in DOM = TOP visually */}
                <button
                  className="mobile-menu-btn secondary"
                  onClick={() => {
                    handleBack()
                    blurSearchInput()
                  }}
                >
                  <i className="fa-solid fa-chevron-left" />
                  <span className="menu-label">Back</span>
                </button>
              </div>
            )}
            <button
              className={`mobile-circle-btn primary ${activeMenu === 'actions' ? 'active' : ''} ${linkMode ? 'link-mode-active' : ''}`}
              onClick={() => toggleMenu('actions')}
              title="Quick Actions"
            >
              <i className="fa-solid fa-plus" />
            </button>
          </div>
        )}
      </div>

      <style>{`
        .mobile-control-bar {
          display: none;
        }

        @media (max-width: 768px) {
          /* Hide desktop FAB wrapper */
          .desktop-fab-wrapper {
            display: none !important;
          }
          
          .mobile-control-bar {
            position: fixed;
            bottom: calc(20px + env(safe-area-inset-bottom, 0px));
            left: 0;
            right: 0;
            display: flex;
            justify-content: center;
            z-index: 4000;
            pointer-events: none;
          }

          .mobile-control-buttons {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 16px;
            pointer-events: auto;
          }

          .mobile-btn-container {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
          }

          /* Circular buttons - transparent background */
          .mobile-circle-btn {
            width: 52px;
            height: 52px;
            border-radius: 50%;
            border: none;
            background: rgba(24, 24, 27, 0.85);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 18px;
            box-shadow: 
              0 4px 16px rgba(0,0,0,0.2),
              0 2px 4px rgba(0,0,0,0.1);
            transition: all 0.2s ease;
            flex-shrink: 0;
          }

          .mobile-circle-btn:active,
          .mobile-circle-btn.active {
            background: rgba(39, 39, 42, 0.95);
            transform: scale(0.95);
          }

          .mobile-circle-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
            transform: none;
          }

          .mobile-circle-btn.primary {
            background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
            box-shadow: 
              0 6px 20px rgba(0,0,0,0.25),
              0 2px 6px rgba(0,0,0,0.15);
          }

          .mobile-circle-btn.link-mode-active {
            background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%) !important;
            box-shadow: 
              0 6px 20px rgba(59, 130, 246, 0.4),
              0 2px 6px rgba(37, 99, 235, 0.3),
              0 0 0 3px rgba(59, 130, 246, 0.2) !important;
          }

          /* Menu expanding upward - absolute positioned to not shift buttons */
          .mobile-menu-upward {
            position: absolute;
            bottom: 60px;
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            flex-direction: column-reverse;
            gap: 5px;
            animation: slideUpFade 0.2s ease-out;
          }

          @keyframes slideUpFade {
            from {
              opacity: 0;
              transform: translateX(-50%) translateY(8px);
            }
            to {
              opacity: 1;
              transform: translateX(-50%) translateY(0);
            }
          }

          /* Menu section label */
          .mobile-menu-label {
            font-size: 10px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: rgba(255,255,255,0.5);
            text-align: center;
            padding: 6px 12px;
            background: rgba(24, 24, 27, 0.75);
            border-radius: 8px;
          }

          .mobile-menu-btn {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 12px 16px;
            background: rgba(24, 24, 27, 0.92);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: white;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            font-size: 16px;
            font-weight: 500;
            white-space: nowrap;
            min-height: 54px;
            box-shadow: 
              0 2px 8px rgba(0,0,0,0.12),
              0 1px 3px rgba(0,0,0,0.08);
            transition: all 0.15s ease;
          }

          .mobile-menu-btn:active {
            background: rgba(63, 63, 70, 0.95);
            transform: scale(0.98);
          }

          .mobile-menu-btn.secondary {
            background: rgba(63, 63, 70, 0.85);
          }

          .mobile-menu-btn.danger {
            background: rgba(220, 38, 38, 0.9);
          }

          .mobile-menu-btn.active {
            background: rgba(59, 130, 246, 0.9) !important;
          }

          .mobile-menu-btn .menu-icon {
            width: 20px;
            text-align: center;
            font-size: 20px;
          }

          .mobile-menu-btn .menu-label {
            flex: 1;
          }

          .mobile-menu-btn i {
            width: 20px;
            text-align: center;
            flex-shrink: 0;
            font-size: 20px;
          }

          /* Full screen icon - white square */
          .menu-icon-box {
            width: 14px;
            height: 14px;
            background: white;
            border-radius: 2px;
            flex-shrink: 0;
          }

          /* Search container */
          .mobile-search-container {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 10px 14px;
            background: rgba(24, 24, 27, 0.92);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border-radius: 10px;
            min-height: 54px;
            box-shadow: 
              0 2px 8px rgba(0,0,0,0.12),
              0 1px 3px rgba(0,0,0,0.08);
          }

          .mobile-search-container i {
            color: rgba(255,255,255,0.5);
            font-size: 16px;
          }

          .mobile-search-input {
            flex: 1;
            background: transparent;
            border: none;
            color: white;
            font-size: 16px;
            outline: none;
            min-width: 100px;
          }

          .mobile-search-input::placeholder {
            color: rgba(255,255,255,0.4);
          }

          .mobile-no-results {
            padding: 10px 14px;
            color: rgba(255,255,255,0.5);
            font-size: 12px;
            text-align: center;
            background: rgba(24, 24, 27, 0.92);
            backdrop-filter: blur(12px);
            border-radius: 10px;
          }
        }
      `}</style>
    </div>
  )
}
