import { useState, useCallback, useRef, useEffect } from 'react'
import { useReactFlow } from '@xyflow/react'
import { QuickActionsFab } from './QuickActionsFab'
import type { DesktopPanelMode } from './RightPanel'

interface NodeType {
  type: string
  label: string
  icon?: string
}

interface Props {
  nodeTypes: NodeType[]
  onAddNode: (type: string) => void
  onDeleteSelected?: () => void
  selectionCount?: number
  desktopPanelMode?: DesktopPanelMode
  onDesktopPanelModeChange?: (mode: DesktopPanelMode) => void
}

export function MobileControlBar({ 
  nodeTypes, 
  onAddNode, 
  onDeleteSelected, 
  selectionCount = 0,
  desktopPanelMode = 'quarter',
  onDesktopPanelModeChange 
}: Props) {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const [showPanelMenu, setShowPanelMenu] = useState(false)
  const [showCanvasMenu, setShowCanvasMenu] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  // Close menus on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowPanelMenu(false)
        setShowCanvasMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div className="mobile-control-bar" ref={containerRef}>
      {/* Panel Menu - expands upward */}
      {showPanelMenu && onDesktopPanelModeChange && (
        <div className="mobile-menu-popup">
          <button 
            className="mobile-menu-item"
            onClick={() => {
              onDesktopPanelModeChange('quarter')
              setShowPanelMenu(false)
            }}
          >
            <span>¼</span>
            <span>Quarter</span>
          </button>
          <button 
            className="mobile-menu-item"
            onClick={() => {
              onDesktopPanelModeChange('half')
              setShowPanelMenu(false)
            }}
          >
            <span>½</span>
            <span>Half</span>
          </button>
          <button 
            className="mobile-menu-item"
            onClick={() => {
              onDesktopPanelModeChange('full')
              setShowPanelMenu(false)
            }}
          >
            <span>⬛</span>
            <span>Full</span>
          </button>
          <button 
            className="mobile-menu-item"
            onClick={() => {
              onDesktopPanelModeChange('hidden')
              setShowPanelMenu(false)
            }}
          >
            <span>✕</span>
            <span>Hide</span>
          </button>
        </div>
      )}

      {/* Canvas Controls Menu - expands upward */}
      {showCanvasMenu && (
        <div className="mobile-menu-popup canvas-menu">
          <button 
            className="mobile-menu-item"
            onClick={() => {
              zoomIn()
              setShowCanvasMenu(false)
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
            <span>Zoom In</span>
          </button>
          <button 
            className="mobile-menu-item"
            onClick={() => {
              zoomOut()
              setShowCanvasMenu(false)
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
            <span>Zoom Out</span>
          </button>
          <button 
            className="mobile-menu-item"
            onClick={() => {
              fitView({ padding: 0.2 })
              setShowCanvasMenu(false)
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
            <span>Fit View</span>
          </button>
        </div>
      )}

      <div className="mobile-control-buttons">
        {/* Panel Controls Button - sidebar icon */}
        {onDesktopPanelModeChange && (
          <button
            className={`mobile-control-btn ${showPanelMenu ? 'active' : ''}`}
            onClick={() => {
              setShowPanelMenu(!showPanelMenu)
              setShowCanvasMenu(false)
            }}
            title="Panel Size"
            aria-label="Panel Size"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
          </button>
        )}

        {/* Canvas Controls Button - layers/view icon */}
        <button
          className={`mobile-control-btn ${showCanvasMenu ? 'active' : ''}`}
          onClick={() => {
            setShowCanvasMenu(!showCanvasMenu)
            setShowPanelMenu(false)
          }}
          title="View Controls"
          aria-label="View Controls"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="12 2 2 7 12 12 22 7 12 2" />
            <polyline points="2 17 12 22 22 17" />
            <polyline points="2 12 12 17 22 12" />
          </svg>
        </button>

        {/* QuickActionsFab - not integrated, standalone */}
        <div className="mobile-control-fab-wrapper">
          <QuickActionsFab
            nodeTypes={nodeTypes}
            onAddNode={onAddNode}
            onDeleteSelected={onDeleteSelected}
            selectionCount={selectionCount}
          />
        </div>
      </div>

      <style>{`
        .mobile-control-bar {
          display: none;
        }

        @media (max-width: 768px) {
          .mobile-control-bar {
            position: fixed;
            bottom: calc(16px + env(safe-area-inset-bottom, 0px));
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
            z-index: 4000;
          }

          .mobile-control-buttons {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
          }

          .mobile-control-btn {
            width: 56px;
            height: 56px;
            border-radius: 50%;
            border: none;
            background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            font-size: 20px;
            flex-shrink: 0;
            box-shadow: 
              0 4px 16px rgba(0,0,0,0.2),
              0 2px 4px rgba(0,0,0,0.1),
              inset 0 1px 0 rgba(255,255,255,0.1);
            transition: all 0.2s ease;
          }

          .mobile-control-btn:active,
          .mobile-control-btn.active {
            background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
            transform: scale(0.95);
          }

          .mobile-control-fab-wrapper {
            display: flex;
            align-items: center;
            flex-shrink: 0;
          }

          .mobile-menu-popup {
            display: flex;
            flex-direction: column-reverse;
            gap: 8px;
            margin-bottom: 8px;
            align-items: center;
          }

          .mobile-menu-item {
            display: flex;
            align-items: center;
            gap: 12px;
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

          .mobile-menu-item:active {
            background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
            transform: scale(0.98);
          }

          .mobile-menu-item span:first-child {
            font-size: 18px;
            width: 24px;
            text-align: center;
          }

          .mobile-menu-item svg {
            flex-shrink: 0;
          }
        }
      `}</style>
    </div>
  )
}
