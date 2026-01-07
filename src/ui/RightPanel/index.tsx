import { useState, useEffect, useCallback } from 'react'
import * as React from 'react'

import { CycleDetectionPanel } from '../CycleDetectionPanel'
import { GraphConstraintsPanel } from '../GraphConstraintsPanel'
import { TypeManager } from '../TypeManager'
import { EdgeEditor } from './components/EdgeEditor'
import { NodeEditor } from './components/NodeEditor'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'

import type { TGraphDoc, TNodeTypeConfig, TGraphNode, TGraphEdge } from '../../core/graphSchema'
import type { AppNode, AppEdge } from '../../types/reactflow'

export type PanelMode = 'hidden' | 'half' | 'full'
export type DesktopPanelMode = 'hidden' | 'quarter' | 'half' | 'full'

type Props = {
  doc: TGraphDoc
  domainDoc?: GraphDocument | null // Domain model for cycle detection reactivity
  version?: number // Version counter to trigger re-renders
  onTitleChange: (title: string) => void
  nodes: AppNode[]
  edges: AppEdge[]
  onNodeChange: (id: string, patch: Partial<TGraphNode>) => void
  onEdgeChange: (id: string, patch: Partial<TGraphEdge>) => void
  onAddType: (t: TNodeTypeConfig) => void
  onDeleteType: (typeId: string) => void
  // Mobile panel mode control (optional for backwards compatibility)
  panelMode?: PanelMode
  onPanelModeChange?: (mode: PanelMode) => void
  // Desktop panel mode control
  desktopPanelMode?: DesktopPanelMode
  onDesktopPanelModeChange?: (mode: DesktopPanelMode) => void
  // When rendered inside MobileBottomSheet, hide internal mobile controls
  isMobileSheet?: boolean
}

export function RightPanel({
  doc,
  domainDoc,
  version = 0,
  onTitleChange,
  nodes,
  edges,
  onNodeChange,
  onEdgeChange,
  onAddType,
  onDeleteType,
  panelMode,
  onPanelModeChange,
  desktopPanelMode,
  onDesktopPanelModeChange,
  isMobileSheet,
}: Props) {
  const selectedNode = nodes.find((n) => n.selected)
  const selectedEdge = edges.find((e) => e.selected)
  const [showTypeManager, setShowTypeManager] = useState(false)
  const [customWidth, setCustomWidth] = useState<number | null>(null)
  const [isResizing, setIsResizing] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1200
  )

  // Internal panel state for when not controlled externally
  const [internalMode, setInternalMode] = useState<PanelMode>('hidden')
  const [internalDesktopMode, setInternalDesktopMode] = useState<DesktopPanelMode>('quarter')

  // Use external control if provided, otherwise internal
  const currentMode = panelMode ?? internalMode
  const setMode = onPanelModeChange ?? setInternalMode
  const currentDesktopMode = desktopPanelMode ?? internalDesktopMode
  const setDesktopMode = onDesktopPanelModeChange ?? setInternalDesktopMode

  // Calculate width based on desktop mode
  const getDesktopWidth = useCallback(() => {
    if (customWidth !== null) return customWidth
    switch (currentDesktopMode) {
      case 'hidden':
        return 0
      case 'quarter':
        return Math.max(280, windowWidth * 0.25)
      case 'half':
        return Math.max(400, windowWidth * 0.5)
      case 'full':
        return windowWidth
      default:
        return 340
    }
  }, [currentDesktopMode, customWidth, windowWidth])

  const startResizing = useCallback((_mouseDownEvent: React.MouseEvent) => {
    setIsResizing(true)
    // Clear custom width when starting to resize
    setCustomWidth(null)
  }, [])

  const stopResizing = useCallback(() => {
    setIsResizing(false)
  }, [])

  const resize = useCallback(
    (mouseMoveEvent: MouseEvent) => {
      if (isResizing) {
        const newWidth = window.innerWidth - mouseMoveEvent.clientX
        if (newWidth > 200 && newWidth < window.innerWidth) {
          setCustomWidth(newWidth)
        }
      }
    },
    [isResizing]
  )

  useEffect(() => {
    window.addEventListener('mousemove', resize)
    window.addEventListener('mouseup', stopResizing)
    return () => {
      window.removeEventListener('mousemove', resize)
      window.removeEventListener('mouseup', stopResizing)
    }
  }, [resize, stopResizing])

  // Detect mobile and handle resize
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768
      setIsMobile(mobile)
      setWindowWidth(window.innerWidth)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Reset custom width when changing modes
  useEffect(() => {
    setCustomWidth(null)
  }, [currentDesktopMode])

  // Determine visibility for mobile vs desktop
  const showPanel = isMobileSheet
    ? true
    : isMobile
      ? currentMode !== 'hidden'
      : currentDesktopMode !== 'hidden'

  // Desktop width
  const desktopWidth = getDesktopWidth()

  // If rendered inside MobileBottomSheet, return simplified content
  if (isMobileSheet) {
    return (
      <div className="right-panel-content">
        {showTypeManager && (
          <TypeManager
            doc={doc}
            onClose={() => setShowTypeManager(false)}
            onAddType={(t) => {
              onAddType(t)
              setShowTypeManager(false)
            }}
            onDeleteType={onDeleteType}
          />
        )}

        <div className="panel-section">
          <h3 className="panel-title">Document</h3>
          <div className="form-group">
            <label>Title</label>
            <input
              className="input-field"
              value={doc.title}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="Untitled Diagram"
            />
          </div>
          <button className="btn-secondary" onClick={() => setShowTypeManager(true)}>
            Manage Node Types
          </button>
        </div>

        <div className="panel-divider" />

        <div className="panel-section properties-section">
          <h3 className="panel-title">Properties</h3>

          {!selectedNode && !selectedEdge && (
            <>
              <div className="empty-state">Select a node or edge to edit its properties.</div>
              <div className="panel-divider" />
              <CycleDetectionPanel doc={domainDoc || null} version={version} />
              <div className="panel-divider" />
              <GraphConstraintsPanel />
            </>
          )}

          {selectedNode && (
            <NodeEditor
              key={selectedNode.id}
              node={selectedNode}
              onChange={onNodeChange}
              doc={doc}
            />
          )}

          {selectedEdge && (
            // @ts-expect-error - AppEdge label might be ReactNode but we know it's string in our domain
            <EdgeEditor key={selectedEdge.id} edge={selectedEdge} onChange={onEdgeChange} />
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`app-right-panel ${currentDesktopMode === 'hidden' && !isMobile ? 'desktop-hidden' : ''} ${currentDesktopMode === 'full' && !isMobile ? 'desktop-full' : ''} ${isMobile ? `mobile-mode-${currentMode}` : ''}`}
      style={{
        width: isMobile ? undefined : currentDesktopMode === 'hidden' ? 0 : desktopWidth,
        minWidth: isMobile ? undefined : currentDesktopMode === 'hidden' ? 0 : undefined,
      }}
    >
      {/* Resize handle - only show when not hidden and not full */}
      {currentDesktopMode !== 'hidden' && currentDesktopMode !== 'full' && !isMobile && (
        <div
          className={`resize-handle ${isResizing ? 'resizing' : ''}`}
          onMouseDown={startResizing}
        />
      )}

      {/* Desktop hidden state - show tab to reopen */}
      {currentDesktopMode === 'hidden' && !isMobile && (
        <button
          className="panel-reopen-tab"
          onClick={() => setDesktopMode('quarter')}
          title="Open Document Panel"
        >
          <span className="tab-icon">◀</span>
          <span className="tab-label">DOC</span>
        </button>
      )}

      {/* Desktop panel mode controls */}
      {currentDesktopMode !== 'hidden' && !isMobile && (
        <div className="desktop-panel-controls">
          <div className="panel-mode-buttons">
            <button
              className={`mode-btn ${currentDesktopMode === 'quarter' ? 'active' : ''}`}
              onClick={() => setDesktopMode('quarter')}
              title="Quarter width (25%)"
            >
              ¼
            </button>
            <button
              className={`mode-btn ${currentDesktopMode === 'half' ? 'active' : ''}`}
              onClick={() => setDesktopMode('half')}
              title="Half width (50%)"
            >
              ½
            </button>
            <button
              className={`mode-btn ${currentDesktopMode === 'full' ? 'active' : ''}`}
              onClick={() => setDesktopMode('full')}
              title="Full width"
            >
              ⬛
            </button>
            <button
              className="mode-btn close-btn"
              onClick={() => setDesktopMode('hidden')}
              title="Hide panel"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Mobile panel controls - floating circular buttons showing non-active states */}
      {isMobile && !isMobileSheet && (
        <div className="mobile-panel-fab-container">
          {currentMode !== 'hidden' && (
            <button
              className="mobile-panel-fab"
              onClick={() => setMode('hidden')}
              title="Hide panel"
              aria-label="Hide panel"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          )}
          {currentMode !== 'half' && (
            <button
              className="mobile-panel-fab"
              onClick={() => setMode('half')}
              title="Half screen"
              aria-label="Half screen"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="3" y1="12" x2="21" y2="12" />
              </svg>
            </button>
          )}
          {currentMode !== 'full' && (
            <button
              className="mobile-panel-fab"
              onClick={() => setMode('full')}
              title="Full screen"
              aria-label="Full screen"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" />
              </svg>
            </button>
          )}
        </div>
      )}

      {showPanel && (
        <div className="right-panel">
          {showTypeManager && (
            <TypeManager
              doc={doc}
              onClose={() => setShowTypeManager(false)}
              onAddType={(t) => {
                onAddType(t)
                setShowTypeManager(false)
              }}
              onDeleteType={onDeleteType}
            />
          )}

          <div className="panel-section">
            <h3 className="panel-title">Document</h3>
            <div className="form-group">
              <label>Title</label>
              <input
                className="input-field"
                value={doc.title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="Untitled Diagram"
              />
            </div>
            <button className="btn-secondary" onClick={() => setShowTypeManager(true)}>
              Manage Node Types
            </button>
          </div>

          <div className="panel-divider" />

          <div className="panel-section properties-section">
            <h3 className="panel-title">Properties</h3>

            {!selectedNode && !selectedEdge && (
              <>
                <div className="empty-state">Select a node or edge to edit its properties.</div>
                <div className="panel-divider" />
                <CycleDetectionPanel doc={domainDoc || null} version={version} />
                <div className="panel-divider" />
                <GraphConstraintsPanel />
              </>
            )}

            {selectedNode && (
              <NodeEditor
                key={selectedNode.id}
                node={selectedNode}
                onChange={onNodeChange}
                doc={doc}
              />
            )}

            {selectedEdge && (
              <>
                {/* @ts-expect-error - AppEdge label might be ReactNode but we know it's string in our domain */}
                <EdgeEditor key={selectedEdge.id} edge={selectedEdge} onChange={onEdgeChange} />
                <div className="panel-divider" />
                <CycleDetectionPanel doc={domainDoc || null} version={version} />
              </>
            )}
          </div>
        </div>
      )}

      <style>{`
                /* Desktop panel hidden state - tab to reopen */
                .panel-reopen-tab {
                    position: absolute;
                    right: 0;
                    top: 50%;
                    transform: translateX(0) translateY(-50%);
                    width: 28px;
                    height: 80px;
                    background: var(--panel, #fff);
                    border: 1px solid var(--muted, #ddd);
                    border-right: none;
                    border-radius: 8px 0 0 8px;
                    cursor: pointer;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    font-size: 10px;
                    color: var(--ink, #666);
                    z-index: 102;
                    box-shadow: -2px 0 8px rgba(0,0,0,0.1);
                    transition: all 0.2s ease;
                }
                .panel-reopen-tab:hover {
                    width: 32px;
                    background: var(--bg, #f5f5f5);
                }
                .panel-reopen-tab .tab-icon {
                    font-size: 12px;
                }
                .panel-reopen-tab .tab-label {
                    writing-mode: vertical-rl;
                    text-orientation: mixed;
                    font-size: 11px;
                    font-weight: 500;
                }
                
                .right-panel {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    overflow-y: auto;
                    height: 100%;
                    /* Ensure content isn't hidden by the FAB at the bottom */
                    padding-bottom: 120px;
                }
                
                .app-right-panel.desktop-hidden {
                    width: 0 !important;
                    min-width: 0 !important;
                    border-left: none;
                    overflow: visible !important;
                }
                
                .app-right-panel.desktop-full {
                    position: fixed;
                    top: 48px;
                    right: 0;
                    bottom: 0;
                    z-index: 500;
                }
                
                /* Desktop panel mode controls */
                .desktop-panel-controls {
                    position: sticky;
                    top: 0;
                    z-index: 10;
                    background: var(--panel, #fff);
                    border-bottom: 1px solid var(--muted, #e5e7eb);
                    padding: 8px 12px;
                    display: flex;
                    justify-content: center;
                }
                
                .panel-mode-buttons {
                    display: flex;
                    gap: 4px;
                    background: var(--bg, #f5f5f5);
                    padding: 4px;
                    border-radius: 8px;
                }
                
                .panel-mode-buttons .mode-btn {
                    width: 36px;
                    height: 32px;
                    border: none;
                    border-radius: 6px;
                    background: transparent;
                    color: var(--ink, #666);
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                
                .panel-mode-buttons .mode-btn:hover {
                    background: var(--panel, #fff);
                }
                
                .panel-mode-buttons .mode-btn.active {
                    background: var(--panel, #fff);
                    color: var(--accent, #16a34a);
                    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                }
                
                .panel-mode-buttons .mode-btn.close-btn {
                    color: var(--ink, #999);
                    margin-left: 4px;
                }
                
                .panel-mode-buttons .mode-btn.close-btn:hover {
                    color: #dc2626;
                    background: #fee2e2;
                }
                
                /* Mobile panel controls */
                .mobile-panel-controls {
                    display: none;
                }
                
                @media (max-width: 768px) {
                    .panel-toggle.desktop-toggle {
                        display: none;
                    }
                    
                    /* Mobile floating panel buttons - HIDDEN, now controlled by MobileControlBar */
                    .mobile-panel-fab-container {
                        display: none !important;
                    }
                    
                    .mobile-panel-fab {
                        width: 48px;
                        height: 48px;
                        border-radius: 50%;
                        border: none;
                        background: #18181b;
                        color: white;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        box-shadow: 
                            0 2px 8px rgba(0,0,0,0.2),
                            0 4px 16px rgba(0,0,0,0.1);
                        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    }
                    
                    .mobile-panel-fab:active {
                        transform: scale(0.92);
                        box-shadow: 0 1px 4px rgba(0,0,0,0.2);
                    }
                    
                    .mobile-panel-fab svg {
                        width: 20px;
                        height: 20px;
                    }
                    
                    /* Mobile panel modes */
                    .app-right-panel.mobile-mode-hidden {
                        height: 0 !important;
                        min-height: 0 !important;
                        max-height: 0 !important;
                        overflow: hidden;
                        border: none;
                        pointer-events: none; /* Don't intercept clicks when hidden */
                    }
                    
                    .app-right-panel.mobile-mode-hidden .mobile-panel-fab-container {
                        pointer-events: auto; /* But allow clicks on the controls */
                    }
                    
                    .app-right-panel.mobile-mode-half {
                        height: 50vh !important;
                        min-height: 200px;
                        max-height: 50vh;
                        overflow: hidden; /* Container doesn't scroll, content does */
                        display: flex;
                        flex-direction: column;
                    }
                    
                    .app-right-panel.mobile-mode-full {
                        height: calc(100vh - 48px) !important;
                        min-height: calc(100vh - 48px);
                        max-height: calc(100vh - 48px);
                        overflow: hidden; /* Container doesn't scroll, content does */
                        display: flex;
                        flex-direction: column;
                    }
                    
                    /* Ensure panel content scrolls properly */
                    .app-right-panel.mobile-mode-half .right-panel,
                    .app-right-panel.mobile-mode-full .right-panel {
                        flex: 1;
                        overflow-y: auto !important;
                        -webkit-overflow-scrolling: touch; /* Smooth scrolling on iOS */
                        padding-bottom: 80px; /* Space for bottom controls */
                        min-height: 0; /* Required for flex scroll */
                    }
                }
            `}</style>
    </div>
  )
}
