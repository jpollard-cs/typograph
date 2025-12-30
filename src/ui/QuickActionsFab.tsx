import { useState, useCallback, useRef, useEffect } from 'react'

interface NodeType {
  type: string
  label: string
  icon?: string
}

interface Props {
  nodeTypes: NodeType[]
  onAddNode: (type: string) => void
  onDeleteSelected?: () => void
  onConnect?: () => void
  linkMode?: boolean
  onLinkModeChange?: (enabled: boolean) => void
  linkModeSelectionCount?: number
  selectionCount?: number
  mobileIntegrated?: boolean
  hidden?: boolean
}

export function QuickActionsFab({ 
  nodeTypes, 
  onAddNode, 
  onDeleteSelected, 
  onConnect, 
  linkMode: externalLinkMode = false,
  onLinkModeChange,
  linkModeSelectionCount = 0,
  selectionCount = 0,
  mobileIntegrated = false,
  hidden = false
}: Props) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showNodeTypes, setShowNodeTypes] = useState(false)
  const [showSearch, setShowSearch] = useState(false) // Mobile: typeahead mode
  const [searchLocked, setSearchLocked] = useState(false) // Whether user has interacted with search
  const [filter, setFilter] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const mobileSearchRef = useRef<HTMLInputElement>(null)
  
  const linkMode = externalLinkMode
  
  // Check if device supports hover (desktop) - use state to handle SSR and re-check
  const [supportsHover, setSupportsHover] = useState(false)
  
  useEffect(() => {
    // Check both hover capability AND that it's not a touch device
    const hasHover = window.matchMedia('(hover: hover)').matches
    const hasPointer = window.matchMedia('(pointer: fine)').matches
    setSupportsHover(hasHover && hasPointer)
  }, [])

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false)
        setShowNodeTypes(false)
        setShowSearch(false)
        setSearchLocked(false)
        setFilter('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Focus search when submenu opens (desktop) - but not auto-focus on hover
  useEffect(() => {
    if (showNodeTypes && searchInputRef.current && !supportsHover) {
      searchInputRef.current.focus()
    }
  }, [showNodeTypes, supportsHover])

  // Focus mobile search when it opens
  useEffect(() => {
    if (showSearch && mobileSearchRef.current) {
      mobileSearchRef.current.focus()
    }
    if (!showSearch) {
      setSearchLocked(false)
    }
  }, [showSearch])

  const handleToggle = useCallback(() => {
    if (isExpanded) {
      setIsExpanded(false)
      setShowNodeTypes(false)
      setShowSearch(false)
      setFilter('')
    } else {
      setIsExpanded(true)
    }
  }, [isExpanded])

  const handleAddNodeClick = useCallback(() => {
    setShowNodeTypes(true)
    setShowSearch(false)
  }, [])

  const handleNodeTypeClick = useCallback((type: string) => {
    onAddNode(type)
    setIsExpanded(false)
    setShowNodeTypes(false)
    setShowSearch(false)
    setFilter('')
  }, [onAddNode])

  const handleBack = useCallback(() => {
    if (showSearch) {
      setShowSearch(false)
      setFilter('')
    } else {
      setShowNodeTypes(false)
      setFilter('')
    }
  }, [showSearch])

  const handleShowSearch = useCallback(() => {
    setShowSearch(true)
  }, [])
  
  const handleSearchFocus = useCallback(() => {
    setSearchLocked(true)
  }, [])
  
  const handleSearchMouseLeave = useCallback(() => {
    // Only close if user hasn't clicked into the search
    if (!searchLocked) {
      setShowSearch(false)
      setFilter('')
    }
  }, [searchLocked])

  const handleDelete = useCallback(() => {
    if (onDeleteSelected) {
      onDeleteSelected()
      setIsExpanded(false)
    }
  }, [onDeleteSelected])

  const handleToggleLinkMode = useCallback(() => {
    if (onLinkModeChange) {
      onLinkModeChange(!linkMode)
    }
    setIsExpanded(false)
  }, [linkMode, onLinkModeChange])

  const handleConnect = useCallback(() => {
    if (onConnect) {
      onConnect()
      setIsExpanded(false)
    }
  }, [onConnect])

  // Get quick types (first 4) and filtered other types
  const quickTypes = nodeTypes.slice(0, 4)
  const filteredTypes = filter
    ? nodeTypes.filter(t => t.label.toLowerCase().includes(filter.toLowerCase()))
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
          {/* Desktop view: Expandable circular buttons that become pills on hover */}
          <div className="fab-submenu-desktop">
            {filter && filteredTypes.map((t) => (
              <button
                key={t.type}
                className="fab-search-result-btn"
                onClick={() => handleNodeTypeClick(t.type)}
              >
                <span className="fab-search-result-icon">
                  {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '📦')}
                </span>
                <span className="fab-search-result-label">{t.label}</span>
              </button>
            ))}
            
            {filter && filteredTypes.length === 0 && (
              <div className="fab-search-result-btn disabled">
                <span className="fab-search-result-label">No matches</span>
              </div>
            )}
            
            {!filter && quickTypes.map((t) => (
              <button
                key={t.type}
                className="fab-type-btn"
                onClick={() => handleNodeTypeClick(t.type)}
              >
                <span className="fab-type-icon">
                  {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '📦')}
                </span>
                <span className="fab-type-label">{t.label}</span>
              </button>
            ))}
            
            <div className="fab-search-pill">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={searchInputRef}
                className="fab-search-inline"
                type="text"
                placeholder="Search..."
                value={filter}
                onChange={e => setFilter(e.target.value)}
              />
            </div>
            
            <button className="fab-type-btn secondary" onClick={handleBack}>
              <span className="fab-type-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </span>
              <span className="fab-type-label">Back</span>
            </button>
          </div>
          
          {/* Mobile view: Smooth animated transition between buttons and search */}
          <div 
            className={`fab-submenu-mobile ${showSearch ? 'search-active' : ''}`}
          >
            {/* Back button - always visible */}
            <button className="fab-circle-btn back" onClick={handleBack} title="Back">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            
            {/* Type buttons - animate out when search active */}
            <div className="fab-type-buttons-wrapper">
              {quickTypes.map((t) => (
                <button
                  key={t.type}
                  className="fab-circle-btn type"
                  onClick={() => handleNodeTypeClick(t.type)}
                  title={t.label}
                >
                  {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '📦')}
                </button>
              ))}
              <button 
                className="fab-circle-btn more" 
                onClick={handleShowSearch} 
                title="Search..."
              >
                ⋯
              </button>
            </div>
            
            {/* Search input - expands when search active */}
            <div className="fab-search-wrapper">
              <input
                ref={mobileSearchRef}
                className="fab-mobile-search-input"
                placeholder="Search types..."
                value={filter}
                onChange={e => setFilter(e.target.value)}
                onFocus={handleSearchFocus}
                onClick={handleSearchFocus}
              />
              {filter && showSearch && (
                <div className="fab-mobile-search-results">
                  {filteredTypes.length > 0 ? (
                    filteredTypes.slice(0, 5).map((t) => (
                      <button
                        key={t.type}
                        className="fab-mobile-result-btn"
                        onClick={() => handleNodeTypeClick(t.type)}
                      >
                        <span className="fab-result-icon">
                          {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '📦')}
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
          </div>
        </>
      )}

      {/* Main actions menu - Level 1 */}
      {isExpanded && !showNodeTypes && (
        <div className="fab-actions-list">
          {/* Connect action - show if exactly 2 nodes are selected (normal mode) */}
          {selectionCount === 2 && onConnect && !linkMode && (
            <button
              className="fab-action-item primary"
              onClick={handleConnect}
              title="Connect 2 selected nodes"
            >
              <span className="fab-action-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </span>
              <span className="fab-action-label">Connect Nodes</span>
            </button>
          )}
          
          {/* Delete action - only show if something is selected */}
          {selectionCount > 0 && onDeleteSelected && !linkMode && (
            <button
              className="fab-action-item danger"
              onClick={handleDelete}
              title={`Delete ${selectionCount} selected`}
            >
              <span className="fab-action-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </span>
              <span className="fab-action-label">Delete ({selectionCount})</span>
            </button>
          )}
          
          {/* Link Mode toggle - only show when no nodes are selected or when already in link mode */}
          {(selectionCount === 0 || linkMode) && onConnect && (
            <button
              className={`fab-action-item ${linkMode ? 'active' : 'secondary'}`}
              onClick={handleToggleLinkMode}
              title={linkMode ? 'Exit Link Mode' : 'Enter Link Mode to connect nodes'}
            >
              <span className="fab-action-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </span>
              <span className="fab-action-label">{linkMode ? '✓ Link Mode' : 'Link Mode'}</span>
            </button>
          )}
          
          {/* New Node action */}
          <button
            className="fab-action-item primary"
            onClick={handleAddNodeClick}
            title="New Node"
          >
            <span className="fab-action-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <path d="M12 8v8m-4-4h8" />
              </svg>
            </span>
            <span className="fab-action-label">New Node</span>
            <span className="fab-action-arrow">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </span>
          </button>
        </div>
      )}

      {/* Main toggle button */}
      <button
        className={`fab-toggle ${isExpanded ? 'expanded' : ''} ${linkMode ? 'link-mode-active' : ''}`}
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
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span className="link-mode-text">
              {linkModeSelectionCount === 0 ? 'Tap 2 nodes to connect' : 
               linkModeSelectionCount === 1 ? 'Tap 1 more node' : 
               'Connecting...'}
            </span>
          </div>
        </div>
      )}

      <style>{`
        .quick-actions-fab-container {
          position: fixed;
          bottom: calc(24px + env(safe-area-inset-bottom, 0px));
          right: 24px;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 12px;
          z-index: 4000;
        }
        
        ${mobileIntegrated ? `
          @media (max-width: 768px) {
            .quick-actions-fab-container {
              position: static;
              bottom: auto;
              right: auto;
              left: auto;
              display: flex;
              flex-direction: column-reverse;
              align-items: center;
              gap: 12px;
              z-index: auto;
            }
            
            .fab-actions-list {
              flex-direction: column-reverse;
              align-items: center;
              gap: 8px;
            }
            
            .fab-submenu-mobile,
            .fab-submenu-desktop {
              flex-direction: column-reverse;
              align-items: center;
            }
            
            .fab-toggle {
              width: 56px;
              height: 56px;
              border-radius: 50%;
              background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
              box-shadow: 
                0 4px 16px rgba(0,0,0,0.2),
                0 2px 4px rgba(0,0,0,0.1),
                inset 0 1px 0 rgba(255,255,255,0.1);
            }
            
            .fab-toggle:hover {
              transform: scale(1.05);
            }
            
            .fab-toggle:active {
              background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
              transform: scale(0.95);
            }
            
            .fab-toggle.expanded {
              background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
            }
          }
        ` : ''}
        
        /* Main FAB toggle button */
        .fab-toggle {
          width: 56px;
          height: 56px;
          border-radius: 16px;
          border: none;
          background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 
            0 4px 16px rgba(0,0,0,0.2),
            0 2px 4px rgba(0,0,0,0.1),
            inset 0 1px 0 rgba(255,255,255,0.1);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        .fab-toggle:hover {
          transform: scale(1.05) translateY(-2px);
          box-shadow: 
            0 8px 24px rgba(0,0,0,0.25),
            0 4px 8px rgba(0,0,0,0.15),
            inset 0 1px 0 rgba(255,255,255,0.15);
        }
        
        .fab-toggle:active {
          transform: scale(0.95);
        }
        
        .fab-toggle.expanded {
          background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
          border-radius: 14px;
        }
        
        .fab-toggle-icon {
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        .fab-toggle.expanded .fab-toggle-icon {
          transform: rotate(45deg);
        }
        
        /* Link mode active state */
        .fab-toggle.link-mode-active {
          background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
          box-shadow: 
            0 4px 16px rgba(59, 130, 246, 0.4),
            0 2px 4px rgba(0,0,0,0.1),
            inset 0 1px 0 rgba(255,255,255,0.2);
        }
        
        .fab-toggle.link-mode-active:hover {
          background: linear-gradient(135deg, #60a5fa 0%, #3b82f6 100%);
          box-shadow: 
            0 8px 24px rgba(59, 130, 246, 0.5),
            0 4px 8px rgba(0,0,0,0.15),
            inset 0 1px 0 rgba(255,255,255,0.25);
        }
        
        /* Link mode indicator */
        .fab-link-mode-indicator {
          position: fixed;
          top: 24px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 5000;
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
        
        /* ========== MOBILE STYLES ========== */
        ${!mobileIntegrated ? `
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
            align-items: flex-start;
            gap: 8px;
            animation: fabFadeIn 0.2s ease-out;
          }
          
          /* Circular buttons */
          .fab-circle-btn {
            width: 44px;
            height: 44px;
            min-width: 44px;
            border-radius: 50%;
            border: none;
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 16px;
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
            font-size: 22px;  /* Increase Font Awesome icon size for mobile */
          }
          
          .fab-circle-btn.more {
            background: #52525b;
          }
          
          /* Type buttons wrapper - contains all type buttons and more */
          .fab-type-buttons-wrapper {
            display: flex;
            align-items: center;
            gap: 8px;
            overflow: visible;
            transition: 
              gap 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              opacity 0.2s ease-out;
          }
          
          .fab-type-buttons-wrapper .fab-circle-btn {
            transition: 
              transform 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              opacity 0.2s ease-out,
              width 0.25s cubic-bezier(0.4, 0, 0.2, 1),
              min-width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          }
          
          /* Stagger the button transitions */
          .fab-type-buttons-wrapper .fab-circle-btn:nth-child(1) { transition-delay: 0ms; }
          .fab-type-buttons-wrapper .fab-circle-btn:nth-child(2) { transition-delay: 30ms; }
          .fab-type-buttons-wrapper .fab-circle-btn:nth-child(3) { transition-delay: 60ms; }
          .fab-type-buttons-wrapper .fab-circle-btn:nth-child(4) { transition-delay: 90ms; }
          .fab-type-buttons-wrapper .fab-circle-btn:nth-child(5) { transition-delay: 120ms; }
          
          /* When search is active, collapse the type buttons with staggered animation */
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper {
            gap: 0;
            opacity: 0;
            pointer-events: none;
          }
          
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn {
            width: 0;
            min-width: 0;
            opacity: 0;
            transform: scale(0.6) translateX(-10px);
          }
          
          /* Reverse stagger for collapsing */
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn:nth-child(5) { transition-delay: 0ms; }
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn:nth-child(4) { transition-delay: 25ms; }
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn:nth-child(3) { transition-delay: 50ms; }
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn:nth-child(2) { transition-delay: 75ms; }
          .fab-submenu-mobile.search-active .fab-type-buttons-wrapper .fab-circle-btn:nth-child(1) { transition-delay: 100ms; }
          
          /* Search wrapper - expands when active */
          .fab-search-wrapper {
            display: flex;
            flex-direction: column;
            gap: 8px;
            width: 0;
            opacity: 0;
            overflow: hidden;
            transition: 
              width 0.3s cubic-bezier(0.4, 0, 0.2, 1) 0.1s,
              opacity 0.25s ease-out 0.15s;
            pointer-events: none;
          }
          
          .fab-submenu-mobile.search-active .fab-search-wrapper {
            width: 200px;
            opacity: 1;
            pointer-events: auto;
            transition: 
              width 0.3s cubic-bezier(0.4, 0, 0.2, 1),
              opacity 0.2s ease-out 0.1s;
          }
          
          .fab-mobile-search-input {
            width: 100%;
            padding: 12px 16px;
            background: #18181b;
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 22px;
            color: white;
            font-size: 14px;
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
            padding: 10px 12px;
            background: transparent;
            border: none;
            border-radius: 10px;
            color: white;
            cursor: pointer;
            font-size: 14px;
            text-align: left;
            transition: background 0.15s ease;
          }
          
          .fab-mobile-result-btn:active {
            background: rgba(255,255,255,0.1);
          }
          
          .fab-result-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            font-size: 16px;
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
        }
        ` : ''}
      `}</style>
    </div>
  )
}
