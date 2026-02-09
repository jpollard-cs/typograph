import { useState, useCallback, useRef, useEffect } from 'react'

import { getQuickActionTypes } from './utils/quickActionTypes'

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
  onConnect?: () => void
  onConnectSelected?: () => void // Direct connect when 2 nodes selected
  onInsertGraphRefLinked?: () => void
  linkMode?: boolean
  onLinkModeChange?: (_isLinkMode: boolean) => void
  linkModeSelectionCount?: number
  selectionCount?: number
  mobileIntegrated?: boolean
  hidden?: boolean
  // Group mode props
  groupMode?: boolean
  onGroupModeChange?: (enabled: boolean) => void
  groupModeSelectionCount?: number
  onConfirmGroup?: () => void
}

export function QuickActionsFab({
  nodeTypes,
  quickActionTypeIds,
  onAddNode,
  onDeleteSelected,
  onConnect,
  onConnectSelected,
  onInsertGraphRefLinked,
  linkMode: externalLinkMode = false,
  onLinkModeChange: _onLinkModeChange,
  linkModeSelectionCount = 0,
  selectionCount = 0,
  mobileIntegrated = false,
  hidden = false,
  groupMode: externalGroupMode = false,
  onGroupModeChange,
  groupModeSelectionCount = 0,
  onConfirmGroup,
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showNodeTypes, setShowNodeTypes] = useState(false)
  const [filter, setFilter] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const mobileSearchRef = useRef<HTMLInputElement>(null)

  const linkMode = externalLinkMode
  const groupMode = externalGroupMode

  const handleToggleGroupMode = useCallback(() => {
    if (onGroupModeChange) {
      onGroupModeChange(!groupMode)
    }
    setIsExpanded(false)
  }, [groupMode, onGroupModeChange])

  const handleConfirmGroupAction = useCallback(() => {
    if (onConfirmGroup) {
      onConfirmGroup()
      setIsExpanded(false)
    }
  }, [onConfirmGroup])

  // Reset iOS viewport zoom after search interaction
  const resetViewport = useCallback(() => {
    // Blur search inputs
    if (searchInputRef.current) {
      searchInputRef.current.blur()
    }
    if (mobileSearchRef.current) {
      mobileSearchRef.current.blur()
    }

    // Small scroll to trigger iOS zoom reset
    const scrollTop = window.pageYOffset
    window.scrollTo({ top: scrollTop + 1, behavior: 'auto' })
    setTimeout(() => {
      window.scrollTo({ top: scrollTop, behavior: 'auto' })
    }, 10)
  }, [])

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false)
        setShowNodeTypes(false)
        setFilter('')
        setSearchFocused(false)
        resetViewport()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [resetViewport])

  const handleToggle = useCallback(() => {
    if (isExpanded) {
      setIsExpanded(false)
      setShowNodeTypes(false)
      setFilter('')
      setSearchFocused(false)
    } else {
      setIsExpanded(true)
    }
  }, [isExpanded])

  const handleAddNodeClick = useCallback(() => {
    setShowNodeTypes(true)
  }, [])

  const handleNodeTypeClick = useCallback(
    (type: string) => {
      onAddNode(type)
      setIsExpanded(false)
      setShowNodeTypes(false)
      setFilter('')
      resetViewport()
    },
    [onAddNode, resetViewport]
  )

  const handleBack = useCallback(() => {
    if (searchFocused || filter) {
      setSearchFocused(false)
      setFilter('')
    } else {
      setShowNodeTypes(false)
    }
    resetViewport()
  }, [searchFocused, filter, resetViewport])

  const handleDelete = useCallback(() => {
    if (onDeleteSelected) {
      onDeleteSelected()
      setIsExpanded(false)
    }
  }, [onDeleteSelected])

  const handleConnect = useCallback(() => {
    // If 2 nodes selected and we have direct connect handler, use it
    if (selectionCount === 2 && onConnectSelected) {
      onConnectSelected()
    } else if (onConnect) {
      onConnect()
    }
    setIsExpanded(false)
  }, [onConnect, onConnectSelected, selectionCount])

  const handleInsertGraphRefLinked = useCallback(() => {
    if (onInsertGraphRefLinked) {
      onInsertGraphRefLinked()
      setShowNodeTypes(false)
      setIsExpanded(false)
      setFilter('')
      resetViewport()
    }
  }, [onInsertGraphRefLinked, resetViewport])

  // Get quick types (configured max 4)
  const quickTypes = getQuickActionTypes(nodeTypes, quickActionTypeIds)
  const filteredTypes = filter
    ? nodeTypes.filter((t) => t.label.toLowerCase().includes(filter.toLowerCase()))
    : nodeTypes

  // Don't render if hidden
  if (hidden) {
    return null
  }

  return (
    <div className="quick-actions-fab-container" ref={containerRef}>
      {/* Node types submenu */}
      {isExpanded && showNodeTypes && (
        <>
          {/* Desktop view */}
          <div className="fab-submenu-desktop">
            {/* Search results when filter active */}
            {filter &&
              filteredTypes.map((t) => (
                <button
                  key={t.type}
                  className="fab-search-result-btn"
                  onClick={() => handleNodeTypeClick(t.type)}
                >
                  <span className="fab-search-result-icon">
                    {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                  </span>
                  <span className="fab-search-result-label">{t.label}</span>
                </button>
              ))}

            {filter && filteredTypes.length === 0 && (
              <div className="fab-search-result-btn disabled">
                <span className="fab-search-result-label">No matches</span>
              </div>
            )}

            {/* Type buttons - hide when search focused */}
            {!filter && !searchFocused && selectionCount === 1 && onInsertGraphRefLinked && (
              <button className="fab-type-btn graph-ref" onClick={handleInsertGraphRefLinked}>
                <span className="fab-type-icon">
                  <i className="fa-solid fa-diagram-project" />
                </span>
                <span className="fab-type-label">Referenced Graph</span>
              </button>
            )}

            {!filter &&
              !searchFocused &&
              quickTypes.map((t) => (
                <button
                  key={t.type}
                  className="fab-type-btn"
                  onClick={() => handleNodeTypeClick(t.type)}
                >
                  <span className="fab-type-icon">
                    {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                  </span>
                  <span className="fab-type-label">{t.label}</span>
                </button>
              ))}

            {/* Search input */}
            <div className="fab-search-pill">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={searchInputRef}
                className="fab-search-inline"
                type="text"
                placeholder="Search..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => !filter && setSearchFocused(false)}
              />
            </div>

            {/* Back button */}
            <button className="fab-type-btn secondary" onClick={handleBack}>
              <span className="fab-type-icon">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </span>
              <span className="fab-type-label">Back</span>
            </button>
          </div>

          {/* Mobile view */}
          <div className="fab-submenu-mobile">
            {/* Type buttons row - hide when search focused */}
            {!searchFocused && !filter && (
              <div className="fab-type-row">
                <button className="fab-circle-btn back" onClick={handleBack} title="Back">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                {selectionCount === 1 && onInsertGraphRefLinked && (
                  <button
                    className="fab-circle-btn type graph-ref"
                    onClick={handleInsertGraphRefLinked}
                    title="Referenced Graph"
                  >
                    <i className="fa-solid fa-diagram-project" />
                  </button>
                )}
                {quickTypes.map((t) => (
                  <button
                    key={t.type}
                    className="fab-circle-btn type"
                    onClick={() => handleNodeTypeClick(t.type)}
                    title={t.label}
                  >
                    {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                  </button>
                ))}
              </div>
            )}

            {/* Back button when search active */}
            {(searchFocused || filter) && (
              <button className="fab-circle-btn back" onClick={handleBack} title="Back">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
            )}

            {/* Search input */}
            <div className="fab-search-pill-mobile">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={mobileSearchRef}
                className="fab-mobile-search-input"
                placeholder="Search types..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => !filter && setSearchFocused(false)}
              />
            </div>

            {/* Search results */}
            {filter && (
              <div className="fab-mobile-search-results">
                {filteredTypes.length > 0 ? (
                  filteredTypes.slice(0, 5).map((t) => (
                    <button
                      key={t.type}
                      className="fab-mobile-result-btn"
                      onClick={() => handleNodeTypeClick(t.type)}
                    >
                      <span className="fab-result-icon">
                        {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                      </span>
                      <span className="fab-result-label">{t.label}</span>
                    </button>
                  ))
                ) : (
                  <div className="fab-no-results">No matches</div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Main actions menu - Level 1 */}
      {isExpanded && !showNodeTypes && (
        <div className="fab-actions-list">
          {/* Delete action - only show if something is selected */}
          {selectionCount > 0 && onDeleteSelected && !linkMode && (
            <button
              className="fab-action-item danger"
              onClick={handleDelete}
              title={`Delete ${selectionCount} selected`}
            >
              <span className="fab-action-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </span>
              <span className="fab-action-label">Delete ({selectionCount})</span>
            </button>
          )}

          {/* Link Mode toggle / Connect Nodes button */}
          {/* When 2 nodes selected: shows "Connect Nodes" and directly connects */}
          {/* When 0-1 nodes selected: shows "Link Mode" to enter mode */}
          {/* Hidden when group mode is active */}
          {onConnect && !groupMode && (linkMode || selectionCount !== 1) && (
            <button
              className={`fab-action-item ${linkMode ? 'active' : selectionCount === 2 ? 'primary' : 'secondary'}`}
              onClick={handleConnect}
              title={
                linkMode
                  ? 'Exit Link Mode'
                  : selectionCount === 2
                    ? 'Connect the 2 selected nodes'
                    : 'Enter Link Mode to connect nodes'
              }
            >
              <span className="fab-action-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </span>
              <span className="fab-action-label">
                {linkMode ? '✓ Link Mode' : selectionCount === 2 ? 'Connect Nodes' : 'Link Mode'}
              </span>
            </button>
          )}

          {/* Group Selection - Show if objects are selected (new) */}
          {selectionCount > 0 && onGroupModeChange && !groupMode && !linkMode && (
            <button
              className="fab-action-item secondary"
              onClick={handleToggleGroupMode}
              title="Group Selected Nodes"
            >
              <span className="fab-action-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <rect x="14" y="14" width="7" height="7" rx="1" />
                </svg>
              </span>
              <span className="fab-action-label">Group Selection</span>
            </button>
          )}

          {/* Group Mode toggle - for creating subgraphs */}
          {(selectionCount === 0 || groupMode) && onGroupModeChange && !linkMode && (
            <button
              className={`fab-action-item ${groupMode ? 'active group-mode' : 'secondary'}`}
              onClick={handleToggleGroupMode}
              title={groupMode ? 'Exit Group Mode' : 'Enter Group Mode to create a subgraph'}
            >
              <span className="fab-action-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <rect x="14" y="14" width="7" height="7" rx="1" />
                </svg>
              </span>
              <span className="fab-action-label">{groupMode ? '✓ Group Mode' : 'Group Mode'}</span>
            </button>
          )}

          {/* Confirm Group - only show when group mode is active with enough selections */}
          {groupMode && groupModeSelectionCount >= 2 && onConfirmGroup && (
            <button
              className="fab-action-item primary"
              onClick={handleConfirmGroupAction}
              title="Create group from selected nodes"
            >
              <span className="fab-action-icon">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M20 6L9 17l-5-5" />
                </svg>
              </span>
              <span className="fab-action-label">Create Group ({groupModeSelectionCount})</span>
            </button>
          )}

          {/* New Node action */}
          <button className="fab-action-item primary" onClick={handleAddNodeClick} title="New Node">
            <span className="fab-action-icon">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <path d="M12 8v8m-4-4h8" />
              </svg>
            </span>
            <span className="fab-action-label">New Node</span>
            <span className="fab-action-arrow">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </span>
          </button>
        </div>
      )}

      {/* Main toggle button */}
      <button
        className={`fab-toggle ${isExpanded ? 'expanded' : ''} ${linkMode ? 'link-mode-active' : ''} ${groupMode ? 'group-mode-active' : ''}`}
        onClick={handleToggle}
        title={isExpanded ? 'Close' : 'Quick Actions'}
        aria-label={isExpanded ? 'Close' : 'Quick Actions'}
      >
        <svg
          className="fab-toggle-icon"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      {/* Link mode indicator - shown when link mode is active */}
      {linkMode && (
        <div className="fab-link-mode-indicator">
          <div className="link-mode-badge">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span className="link-mode-text">
              {linkModeSelectionCount === 0
                ? 'Link Mode Active - Click two nodes to connect'
                : `${linkModeSelectionCount}/2 - Click the target node`}
            </span>
          </div>
        </div>
      )}

      {/* Group mode indicator - shown when group mode is active */}
      {groupMode && (
        <div className="fab-group-mode-indicator">
          <div className="group-mode-badge">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span className="group-mode-text">
              {groupModeSelectionCount < 2
                ? `Select ${2 - groupModeSelectionCount} more node${2 - groupModeSelectionCount === 1 ? '' : 's'}`
                : `${groupModeSelectionCount} nodes selected`}
            </span>
          </div>
          <div className="group-mode-actions">
            {groupModeSelectionCount >= 2 && onConfirmGroup && (
              <button
                className="group-mode-action-btn confirm"
                onClick={handleConfirmGroupAction}
                title="Create group from selected nodes"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M20 6L9 17l-5-5" />
                </svg>
                Create Group
              </button>
            )}
            <button
              className="group-mode-action-btn cancel"
              onClick={handleToggleGroupMode}
              title="Exit group mode"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
              Cancel
            </button>
          </div>
        </div>
      )}

      <style>{`
        .quick-actions-fab-container {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 2200;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 12px;
        }
        
        .quick-actions-fab-container > * {
          pointer-events: auto;
        }

        /* Mobile override for non-integrated FAB */
        @media (max-width: 768px) {
          .quick-actions-fab-container {
            bottom: 80px;
            right: 16px;
          }
        }

        .fab-action-item.group-mode:hover {
          background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%);
          box-shadow:
            0 6px 20px rgba(139, 92, 246, 0.5),
            0 3px 6px rgba(0,0,0,0.15),
            inset 0 1px 0 rgba(255,255,255,0.25);
        }

                  /* Link mode indicator */
                  .fab-link-mode-indicator {
                    position: fixed;
                  top: 64px;
                  left: 50%;
                  transform: translateX(-50%);
                  z-index: 5001;
                  animation: fabFadeIn 0.3s ease-out;
        }

                  .link-mode-badge {
                    display: flex;
                  align-items: center;
                  gap: 10px;
                  padding: 12px 20px;
                  background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                  color: white;
                  border-radius: 24px;
                  box-shadow:
                  0 8px 24px rgba(59, 130, 246, 0.4),
                  0 4px 8px rgba(0,0,0,0.2),
                  inset 0 1px 0 rgba(255,255,255,0.2);
                  font-size: 14px;
                  font-weight: 600;
                  animation: linkModePulse 2s ease-in-out infinite;
        }

                  @keyframes linkModePulse {
                    0%, 100% {
                      box-shadow:
                  0 8px 24px rgba(59, 130, 246, 0.4),
                  0 4px 8px rgba(0,0,0,0.2),
                  inset 0 1px 0 rgba(255,255,255,0.2);
          }
                  50% {
                    box-shadow:
                  0 12px 32px rgba(59, 130, 246, 0.6),
                  0 6px 12px rgba(0,0,0,0.25),
                  inset 0 1px 0 rgba(255,255,255,0.3);
          }
        }

                  .link-mode-text {
                    letter-spacing: 0.02em;
        }

                  /* Group mode indicator */
                  .fab-group-mode-indicator {
                    position: fixed;
                  top: 64px;
                  left: 50%;
                  transform: translateX(-50%);
                  z-index: 5001;
                  animation: fabFadeIn 0.3s ease-out;
                  display: flex;
                  flex-direction: column;
                  align-items: center;
        }

                  .group-mode-badge {
                    display: flex;
                  align-items: center;
                  gap: 10px;
                  padding: 12px 20px;
                  background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                  color: white;
                  border-radius: 24px;
                  box-shadow:
                  0 8px 24px rgba(139, 92, 246, 0.4),
                  0 4px 8px rgba(0,0,0,0.2),
                  inset 0 1px 0 rgba(255,255,255,0.2);
                  font-size: 14px;
                  font-weight: 600;
                  animation: groupModePulse 2s ease-in-out infinite;
        }

                  @keyframes groupModePulse {
                    0%, 100% {
                      box-shadow:
                  0 8px 24px rgba(139, 92, 246, 0.4),
                  0 4px 8px rgba(0,0,0,0.2),
                  inset 0 1px 0 rgba(255,255,255,0.2);
          }
                  50% {
                    box-shadow:
                  0 12px 32px rgba(139, 92, 246, 0.6),
                  0 6px 12px rgba(0,0,0,0.25),
                  inset 0 1px 0 rgba(255,255,255,0.3);
          }
        }

                  .group-mode-text {
                    letter-spacing: 0.02em;
        }

                  .group-mode-actions {
                    display: flex;
                  justify-content: center;
                  width: 100%;
                  gap: 8px;
                  margin-top: 10px;
        }

                  .group-mode-action-btn {
                    display: flex;
                  align-items: center;
                  gap: 6px;
                  padding: 10px 16px;
                  border: none;
                  border-radius: 20px;
                  font-size: 13px;
                  font-weight: 600;
                  cursor: pointer;
                  transition: all 0.2s;
        }

                  .group-mode-action-btn.confirm {
                    background: linear-gradient(135deg, #00ff88 0%, #00cc6a 100%);
                  color: #0a2015;
                  box-shadow: 0 4px 12px rgba(0, 255, 136, 0.4);
        }

                  .group-mode-action-btn.confirm:hover {
                    transform: translateY(-2px);
                  box-shadow: 0 6px 16px rgba(0, 255, 136, 0.5);
        }

                  .group-mode-action-btn.cancel {
                    background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
                  color: white;
                  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
        }

                  .group-mode-action-btn.cancel:hover {
                    background: linear-gradient(135deg, #4b5563 0%, #374151 100%);
                  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.3);
        }

                  .group-mode-action-btn:active {
                    transform: scale(0.96);
        }

                  /* Actions list - Level 1 */
                  .fab-actions-list {
                    display: flex;
                  flex-direction: column;
                  align-items: flex-end;
                  gap: 8px;
                  animation: fabFadeIn 0.2s ease-out;
        }

                  @keyframes fabFadeIn {
                    from {
                    opacity: 0;
                  transform: translateY(8px);
          }
                  to {
                    opacity: 1;
                  transform: translateY(0);
          }
        }

                  .fab-action-item {
                    display: flex;
                  align-items: center;
                  gap: 10px;
                  padding: 14px 18px;
                  background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
                  color: white;
                  border: none;
                  border-radius: 14px;
                  cursor: pointer;
                  font-size: 14px;
                  font-weight: 500;
                  box-shadow:
                  0 4px 16px rgba(0,0,0,0.2),
                  0 2px 4px rgba(0,0,0,0.1),
                  inset 0 1px 0 rgba(255,255,255,0.08);
                  transition: all 0.2s ease;
                  white-space: nowrap;
        }

                  .fab-action-item:hover {
                    background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  transform: translateX(-4px);
                  box-shadow:
                  0 6px 20px rgba(0,0,0,0.25),
                  0 3px 6px rgba(0,0,0,0.15),
                  inset 0 1px 0 rgba(255,255,255,0.12);
        }

                  .fab-action-item.danger {
                    background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%);
                  box-shadow:
                  0 4px 16px rgba(220, 38, 38, 0.3),
                  0 2px 4px rgba(0,0,0,0.1),
                  inset 0 1px 0 rgba(255,255,255,0.15);
        }

                  .fab-action-item.danger:hover {
                    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                  box-shadow:
                  0 6px 20px rgba(220, 38, 38, 0.4),
                  0 3px 6px rgba(0,0,0,0.15),
                  inset 0 1px 0 rgba(255,255,255,0.2);
        }

                  .fab-action-item:active {
                    transform: scale(0.98);
        }

                  .fab-action-icon {
                    display: flex;
                  align-items: center;
                  justify-content: center;
                  width: 20px;
                  height: 20px;
                  opacity: 0.9;
        }

                  .fab-action-icon svg {
                    width: 20px;
                  height: 20px;
        }

                  .fab-action-label {
                    font-size: 14px;
                  font-weight: 500;
                  letter-spacing: 0.01em;
        }

                  .fab-action-arrow {
                    display: flex;
                  align-items: center;
                  justify-content: center;
                  opacity: 0.5;
                  margin-left: 4px;
        }

                  .fab-action-item.secondary {
                    background: linear-gradient(135deg, #3f3f46 0%, #52525b 100%);
                  padding: 10px 14px;
        }

                  .fab-action-item.secondary:hover {
                    background: linear-gradient(135deg, #52525b 0%, #71717a 100%);
        }

                  .fab-action-item.disabled {
                    background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  opacity: 0.6;
                  cursor: default;
                  pointer-events: none;
        }

                  .fab-action-item.active {
                    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                  box-shadow:
                  0 4px 16px rgba(59, 130, 246, 0.4),
                  0 2px 4px rgba(0,0,0,0.1),
                  inset 0 1px 0 rgba(255,255,255,0.2);
        }

                  .fab-action-item.active:hover {
                    background: linear-gradient(135deg, #60a5fa 0%, #3b82f6 100%);
                  box-shadow:
                  0 6px 20px rgba(59, 130, 246, 0.5),
                  0 3px 6px rgba(0,0,0,0.15),
                  inset 0 1px 0 rgba(255,255,255,0.25);
        }

                  /* Desktop submenu - shown on larger screens */
                  .fab-submenu-desktop {
                    display: flex;
                  flex-direction: column;
                  align-items: flex-end;
                  gap: 8px;
                  animation: fabFadeIn 0.2s ease-out;
        }

                  .fab-submenu-mobile {
                    display: none;
        }

                  /* Expandable type buttons - circle to pill on hover */
                  .fab-type-btn {
                    width: 44px;
                  height: 44px;
                  border-radius: 50%;
                  border: none;
                  background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
                  color: white;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  gap: 0;
                  padding: 0;
                  cursor: pointer;
                  font-size: 16px;
                  overflow: hidden;
                  white-space: nowrap;
                  box-shadow:
                  0 4px 12px rgba(0,0,0,0.25),
                  0 2px 4px rgba(0,0,0,0.15);
                  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

                  .fab-type-icon {
                    display: flex;
                  align-items: center;
                  justify-content: center;
                  width: 44px;
                  min-width: 44px;
                  height: 44px;
                  flex-shrink: 0;
                  font-size: 18px;
                  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

                  .fab-type-label {
                    max-width: 0;
                  opacity: 0;
                  overflow: hidden;
                  font-size: 13px;
                  font-weight: 500;
                  padding-right: 0;
                  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

                  /* Desktop hover - expand to pill with label */
                  @media (hover: hover) {
          .fab-type-btn:hover {
                    width: auto;
                  border-radius: 22px;
                  background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  transform: translateX(-4px);
                  box-shadow:
                  0 6px 20px rgba(0,0,0,0.3),
                  0 3px 6px rgba(0,0,0,0.2);
          }

                  .fab-type-btn:hover .fab-type-icon {
                    width: 36px;
                  min-width: 36px;
                  padding-left: 6px;
          }

                  .fab-type-btn:hover .fab-type-label {
                    max-width: 120px;
                  opacity: 1;
                  padding-right: 16px;
          }
        }

                  .fab-type-btn:active {
                    transform: scale(0.95);
        }

                  .fab-type-btn.secondary {
                    background: linear-gradient(135deg, #3f3f46 0%, #52525b 100%);
        }

                  .fab-type-btn.graph-ref {
                    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                    box-shadow:
                  0 4px 12px rgba(16, 185, 129, 0.35),
                  0 2px 4px rgba(0,0,0,0.15);
        }

                  @media (hover: hover) {
          .fab-type-btn.secondary:hover {
                    width: auto;
                  border-radius: 22px;
                  background: linear-gradient(135deg, #52525b 0%, #71717a 100%);
                  transform: translateX(-4px);
                  box-shadow:
                  0 6px 20px rgba(0,0,0,0.3),
                  0 3px 6px rgba(0,0,0,0.2);
          }

                  .fab-type-btn.secondary:hover .fab-type-icon {
                    width: 36px;
                  min-width: 36px;
                  padding-left: 6px;
          }

                  .fab-type-btn.secondary:hover .fab-type-label {
                    max-width: 60px;
                  opacity: 1;
                  padding-right: 14px;
          }

                  .fab-type-btn.graph-ref:hover {
                    background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
                    box-shadow:
                  0 6px 20px rgba(16, 185, 129, 0.45),
                  0 3px 6px rgba(0,0,0,0.2);
          }
        }

                  .fab-type-btn.disabled {
                    background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  opacity: 0.6;
                  cursor: default;
                  pointer-events: none;
                  width: auto;
                  border-radius: 22px;
                  padding: 0 16px;
        }

                  .fab-type-btn.disabled .fab-type-label {
                    max-width: 120px;
                  opacity: 1;
        }

                  /* Search result buttons - always show full labels */
                  .fab-search-result-btn {
                    display: flex;
                  align-items: center;
                  gap: 12px;
                  padding: 12px 16px;
                  background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
                  color: white;
                  border: none;
                  border-radius: 14px;
                  cursor: pointer;
                  font-size: 14px;
                  font-weight: 500;
                  text-align: left;
                  width: 100%;
                  box-shadow:
                  0 2px 8px rgba(0,0,0,0.15),
                  inset 0 1px 0 rgba(255,255,255,0.05);
                  transition: all 0.2s ease;
        }

                  .fab-search-result-btn:hover {
                    background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  transform: translateX(-2px);
                  box-shadow:
                  0 4px 12px rgba(0,0,0,0.2),
                  inset 0 1px 0 rgba(255,255,255,0.08);
        }

                  .fab-search-result-btn:active {
                    transform: scale(0.98);
        }

                  .fab-search-result-btn.disabled {
                    opacity: 0.5;
                  cursor: default;
                  pointer-events: none;
        }

                  .fab-search-result-icon {
                    display: flex;
                  align-items: center;
                  justify-content: center;
                  width: 24px;
                  height: 24px;
                  font-size: 18px;
                  flex-shrink: 0;
        }

                  .fab-search-result-label {
                    flex: 1;
                  white-space: nowrap;
                  overflow: hidden;
                  text-overflow: ellipsis;
        }

                  .fab-search-pill {
                    display: flex;
                  align-items: center;
                  gap: 10px;
                  padding: 12px 16px;
                  background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
                  color: white;
                  border: none;
                  border-radius: 22px;
                  box-shadow:
                  0 4px 16px rgba(0,0,0,0.2),
                  0 2px 4px rgba(0,0,0,0.1),
                  inset 0 1px 0 rgba(255,255,255,0.08);
                  transition: all 0.2s ease;
        }

                  .fab-search-pill svg {
                    opacity: 0.5;
                  flex-shrink: 0;
        }

                  .fab-search-inline {
                    background: transparent;
                  border: none;
                  color: white;
                  font-size: 14px;
                  font-weight: 500;
                  outline: none;
                  width: 100px;
        }

                  .fab-search-inline::placeholder {
                    color: rgba(255,255,255,0.4);
        }

                  /* Main FAB toggle button */
                  .fab-toggle {
                    width: 56px;
                    height: 56px;
                    border-radius: 50%; /* Make it round */
                    border: none;
                    background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    box-shadow: 
                      0 4px 12px rgba(0,0,0,0.3),
                      0 2px 4px rgba(0,0,0,0.15);
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    z-index: 10; /* Ensure button is above other container items */
                  }

                  .fab-toggle:hover {
                    transform: scale(1.05);
                    box-shadow: 
                      0 6px 16px rgba(0,0,0,0.35),
                      0 3px 6px rgba(0,0,0,0.2);
                    background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
                  }

                  .fab-toggle:active {
                    transform: scale(0.95);
                  }

                  .fab-toggle.expanded {
                    transform: rotate(45deg);
                    background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                    box-shadow: 0 4px 12px rgba(220, 38, 38, 0.4);
                  }

                  .fab-toggle.expanded:hover {
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    transform: rotate(45deg) scale(1.05);
                  }

                  .fab-toggle.link-mode-active {
                    background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                    box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.3);
                    animation: fabPulse 2s infinite;
                  }

                  .fab-toggle.group-mode-active {
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                    box-shadow: 0 0 0 4px rgba(139, 92, 246, 0.3);
                    animation: fabPulse 2s infinite;
                  }

                  @keyframes fabPulse {
                    0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.4); }
                    70% { box-shadow: 0 0 0 10px rgba(59, 130, 246, 0); }
                    100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
                  }

                  .fab-toggle-icon {
                    pointer-events: none;
                  }

                  /* ========== MOBILE STYLES ========== */
                  ${
                    !mobileIntegrated
                      ? `
        @media (max-width: 768px) {
          .quick-actions-fab-container {
            bottom: calc(24px + env(safe-area-inset-bottom, 0px));
            right: auto;
            left: 16px;
            align-items: flex-start;
          }
          
          .fab-actions-list {
            align-items: flex-start;
          }
          
          /* Hide desktop submenu, show mobile */
          .fab-submenu-desktop {
            display: none;
          }
          
          .fab-submenu-mobile {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            animation: fabFadeIn 0.2s ease-out;
          }
          
          /* Row of type buttons */
          .fab-type-row {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          
          /* Circular buttons */
          .fab-circle-btn {
            width: 54px;
            height: 54px;
            min-width: 54px;
            border-radius: 50%;
            border: none;
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 20px;
            box-shadow: 
              0 4px 12px rgba(0,0,0,0.25),
              0 2px 4px rgba(0,0,0,0.15);
            transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
            flex-shrink: 0;
          }
          
          .fab-circle-btn:active {
            transform: scale(0.92);
          }
          
          .fab-circle-btn.back {
            background: #3f3f46;
          }
          
          .fab-circle-btn.type {
            background: #18181b;
            font-size: 24px;  /* Increase Font Awesome icon size for mobile */
          }

          .fab-circle-btn.type.graph-ref {
            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
          }
          
          /* Search always visible at bottom */
          .fab-search-always-visible {
            display: flex;
            flex-direction: column;
            gap: 8px;
            position: relative;
          }
          
          /* Search pill */
          .fab-search-pill-mobile {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 12px 16px;
            background: #18181b;
            color: white;
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 27px;
            min-width: 160px;
            min-height: 54px;
            box-shadow: 
              0 4px 12px rgba(0,0,0,0.25),
              0 2px 4px rgba(0,0,0,0.15);
          }
          
          .fab-search-pill-mobile svg {
            width: 20px;
            height: 20px;
            opacity: 0.6;
            flex-shrink: 0;
          }
          
          .fab-mobile-search-input {
            flex: 1;
            background: transparent;
            border: none;
            color: white;
            font-size: 16px;
            outline: none;
            box-sizing: border-box;
            box-shadow: 
              0 4px 12px rgba(0,0,0,0.25),
              0 2px 4px rgba(0,0,0,0.15);
            transition: border-color 0.15s ease;
          }
          
          .fab-mobile-search-input::placeholder {
            color: rgba(255,255,255,0.4);
          }
          
          .fab-mobile-search-input:focus {
            border-color: rgba(255,255,255,0.25);
          }
          
          .fab-mobile-search-results {
            display: flex;
            flex-direction: column;
            gap: 2px;
            background: #18181b;
            border-radius: 14px;
            padding: 8px;
            box-shadow: 
              0 8px 24px rgba(0,0,0,0.3),
              0 4px 8px rgba(0,0,0,0.2);
            animation: resultsSlideIn 0.2s ease-out;
          }
          
          @keyframes resultsSlideIn {
            from {
              opacity: 0;
              transform: translateY(-8px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          
          .fab-mobile-result-btn {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 12px 14px;
            background: transparent;
            border: none;
            border-radius: 10px;
            color: white;
            cursor: pointer;
            font-size: 16px;
            text-align: left;
            min-height: 54px;
            transition: background 0.15s ease;
          }
          
          .fab-mobile-result-btn:active {
            background: rgba(255,255,255,0.1);
          }
          
          .fab-result-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            font-size: 20px;
          }
          
          .fab-result-label {
            flex: 1;
          }
          
          .fab-no-results {
            padding: 12px;
            text-align: center;
            color: rgba(255,255,255,0.4);
            font-size: 13px;
          }
          
          /* Larger main FAB toggle button for mobile touch targets */
          .fab-toggle {
            width: 76px;
            height: 76px;
          }
          
          .fab-toggle-icon {
            width: 32px;
            height: 32px;
          }
        }
        `
                      : ''
                  }
      `}</style>
    </div>
  )
}
