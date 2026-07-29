import './styles.css'
import { useState, useEffect, useCallback, useMemo, useRef, useId } from 'react'
import * as React from 'react'

import { CycleDetectionPanel } from '../CycleDetectionPanel'
import { GraphConstraintsPanel } from '../GraphConstraintsPanel'
import { TypeManager } from '../TypeManager'
import { INPUT_DEBOUNCE_DELAY } from './components/constants'
import { EdgeEditor, type EditorEdge } from './components/EdgeEditor'
import { NodeEditor } from './components/NodeEditor'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { isDAG } from '../utils/lineageUtils'

import type { TGraphDoc, TGraphNode, TGraphEdge } from '../../core/graphSchema'
import type { AppNode, AppEdge } from '../../types/reactflow'

export type PanelMode = 'hidden' | 'half' | 'full'
export type DesktopPanelMode = 'hidden' | 'quarter' | 'half' | 'full' | 'preview'

type Props = {
  doc: TGraphDoc
  domainDoc?: GraphDocument | null // Domain model for cycle detection reactivity
  version?: number // Version counter to trigger re-renders
  onTitleChange: (title: string) => void
  nodes: AppNode[]
  edges: AppEdge[]
  onNodeChange: (id: string, patch: Partial<TGraphNode>) => void
  onEdgeChange: (id: string, patch: Partial<TGraphEdge>) => void
  onAddType: (t: {
    type: string
    label: string
    style: { bgColor: string; textColor: string; borderColor?: string }
    icon?: string
    remoteIcon?: string
  }) => void
  onDeleteType: (typeId: string) => void
  onImportTypePack?: (file: File) => void
  onRemoveTypePack?: (packId: string) => void
  onTogglePackType?: (typeId: string, disabled: boolean) => void
  onExportPackOverlay?: (packId?: string) => void
  onSetQuickActionTypes?: (typeIds: string[]) => void
  // Mobile panel mode control (optional for backwards compatibility)
  panelMode?: PanelMode
  onPanelModeChange?: (mode: PanelMode) => void
  // Desktop panel mode control
  desktopPanelMode?: DesktopPanelMode
  onDesktopPanelModeChange?: (mode: DesktopPanelMode) => void
  previewEditorSide?: 'left' | 'right'
  onPreviewEditorSideChange?: (side: 'left' | 'right') => void
  previewFocusMode?: boolean
  onPreviewFocusModeChange?: (enabled: boolean) => void
  isRestoringSelection?: boolean
  disableWidthTransition?: boolean
  // When rendered inside MobileBottomSheet, hide internal mobile controls
  isMobileSheet?: boolean
  // Lineage mode props
  lineageMode?: { nodeId: string; direction: 'upstream' | 'downstream' } | null
  onShowLineage?: (mode: { nodeId: string; direction: 'upstream' | 'downstream' }) => void
  onExitLineage?: () => void
  onOpenDetails?: (nodeId: string) => void
  onUpdateConfiguration?: (config: unknown) => boolean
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
  onImportTypePack,
  onRemoveTypePack,
  onTogglePackType,
  onExportPackOverlay,
  onSetQuickActionTypes,
  panelMode,
  onPanelModeChange,
  desktopPanelMode,
  onDesktopPanelModeChange,
  previewEditorSide: previewEditorSideProp,
  onPreviewEditorSideChange,
  previewFocusMode: previewFocusModeProp,
  onPreviewFocusModeChange,
  isRestoringSelection = false,
  disableWidthTransition = false,
  isMobileSheet,
  lineageMode,
  onShowLineage,
  onExitLineage,
  onOpenDetails,
  onUpdateConfiguration,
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

  // Local state for title input to prevent cursor jumping
  const [localTitle, setLocalTitle] = useState(doc.title)
  const [isTitleEditing, setIsTitleEditing] = useState(false)
  const titleTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const titleInputId = useId()

  // Sync title from props when not editing
  useEffect(() => {
    if (!isTitleEditing) {
      setLocalTitle(doc.title)
    }
  }, [doc.title, isTitleEditing])

  // Cleanup title timeout
  useEffect(() => {
    return () => {
      if (titleTimeoutRef.current) clearTimeout(titleTimeoutRef.current)
    }
  }, [])

  // Handle title change with debounce
  const handleTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      setLocalTitle(val)
      setIsTitleEditing(true)

      if (titleTimeoutRef.current) clearTimeout(titleTimeoutRef.current)

      titleTimeoutRef.current = setTimeout(() => {
        onTitleChange(val)
        // Don't set isTitleEditing = false here anymore
      }, INPUT_DEBOUNCE_DELAY)
    },
    [onTitleChange]
  )

  const handleTitleFocus = useCallback(() => {
    setIsTitleEditing(true)
  }, [])

  const handleTitleBlur = useCallback(() => {
    // Clear any pending debounce
    if (titleTimeoutRef.current) {
      clearTimeout(titleTimeoutRef.current)
      titleTimeoutRef.current = null
    }
    // Flush current value to parent
    onTitleChange(localTitle)
    setIsTitleEditing(false)
  }, [localTitle, onTitleChange])

  // Internal panel state for when not controlled externally
  const [internalMode, setInternalMode] = useState<PanelMode>('hidden')
  const [internalDesktopMode, setInternalDesktopMode] = useState<DesktopPanelMode>('quarter')
  const [internalPreviewEditorSide, setInternalPreviewEditorSide] = useState<'left' | 'right'>(
    'left'
  )
  const [internalPreviewFocusMode, setInternalPreviewFocusMode] = useState(false)

  // Use external control if provided, otherwise internal
  const currentMode = panelMode ?? internalMode
  const setMode = onPanelModeChange ?? setInternalMode
  const currentDesktopMode = desktopPanelMode ?? internalDesktopMode
  const setDesktopMode = onDesktopPanelModeChange ?? setInternalDesktopMode
  const previewEditorSide = previewEditorSideProp ?? internalPreviewEditorSide
  const setPreviewEditorSide = onPreviewEditorSideChange ?? setInternalPreviewEditorSide
  const previewFocusMode = previewFocusModeProp ?? internalPreviewFocusMode
  const setPreviewFocusMode = onPreviewFocusModeChange ?? setInternalPreviewFocusMode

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
      case 'preview':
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

  // Compute DAG status for lineage buttons
  // Include version to recompute when edges or their properties change
  const graphIsDAG = useMemo(() => {
    if (!domainDoc || (!selectedNode && !lineageMode)) return true
    const edgeList = domainDoc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      arrowDirection: e.style?.arrowDirection,
    }))
    return isDAG(edgeList)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version signals in-place aggregate mutations
  }, [domainDoc, lineageMode, selectedNode, version])

  // Reset custom width when changing modes
  useEffect(() => {
    setCustomWidth(null)
  }, [currentDesktopMode])

  const previewEligible = !isMobile

  // Preview mode is desktop-only. Fall back to full panel when switching to mobile.
  useEffect(() => {
    if (!previewEligible && currentDesktopMode === 'preview') {
      setDesktopMode('full')
    }
  }, [previewEligible, currentDesktopMode, setDesktopMode])

  useEffect(() => {
    if (currentDesktopMode !== 'preview' && previewFocusMode) {
      setPreviewFocusMode(false)
    }
  }, [currentDesktopMode, previewFocusMode, setPreviewFocusMode])

  const isDesktopPreview = currentDesktopMode === 'preview' && previewEligible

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
            onAddType={onAddType}
            onDeleteType={onDeleteType}
            onImportTypePack={onImportTypePack}
            onRemoveTypePack={onRemoveTypePack}
            onTogglePackType={onTogglePackType}
            onExportPackOverlay={onExportPackOverlay}
            onSetQuickActionTypes={onSetQuickActionTypes}
          />
        )}

        <div className="panel-section">
          <h3 className="panel-title">Document</h3>
          <div className="form-group">
            <label htmlFor={titleInputId}>Title</label>
            <input
              id={titleInputId}
              className="input-field"
              value={localTitle}
              onChange={handleTitleChange}
              onFocus={handleTitleFocus}
              onBlur={handleTitleBlur}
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

          {isRestoringSelection ? (
            <div className="empty-state restoring-selection-state">
              Restoring previously selected item...
            </div>
          ) : (
            <>
              {!selectedNode && !selectedEdge && (
                <>
                  <div className="empty-state">Select a node or edge to edit its properties.</div>
                  <div className="panel-divider" />
                  <CycleDetectionPanel doc={domainDoc || null} version={version} />
                  <div className="panel-divider" />
                  {onUpdateConfiguration && (
                    <GraphConstraintsPanel
                      doc={domainDoc || null}
                      onUpdateConfiguration={onUpdateConfiguration}
                    />
                  )}
                </>
              )}

              {selectedNode && (
                <NodeEditor
                  key={selectedNode.id}
                  node={selectedNode}
                  onChange={onNodeChange}
                  doc={doc}
                  isDAG={graphIsDAG}
                  lineageMode={lineageMode}
                  onShowUpstream={(nodeId) => onShowLineage?.({ nodeId, direction: 'upstream' })}
                  onShowDownstream={(nodeId) =>
                    onShowLineage?.({ nodeId, direction: 'downstream' })
                  }
                  onExitLineage={onExitLineage}
                  previewMode={false}
                  previewEditorSide={previewEditorSide}
                />
              )}

              {selectedEdge && (
                <EdgeEditor
                  key={selectedEdge.id}
                  edge={selectedEdge as unknown as EditorEdge}
                  onChange={onEdgeChange}
                />
              )}
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`app-right-panel ${currentDesktopMode === 'hidden' && !isMobile ? 'desktop-hidden' : ''} ${(currentDesktopMode === 'full' || currentDesktopMode === 'preview') && !isMobile ? 'desktop-full' : ''} ${currentDesktopMode === 'preview' && !isMobile ? 'desktop-preview' : ''} ${isMobile ? `mobile-mode-${currentMode}` : ''} ${disableWidthTransition ? 'disable-width-transition' : ''}`}
      style={{
        width: isMobile ? undefined : currentDesktopMode === 'hidden' ? 0 : desktopWidth,
        minWidth: isMobile ? undefined : currentDesktopMode === 'hidden' ? 0 : undefined,
      }}
    >
      {/* Resize handle - only show when not hidden and not full */}
      {currentDesktopMode !== 'hidden' &&
        currentDesktopMode !== 'full' &&
        currentDesktopMode !== 'preview' &&
        !isMobile && (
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
              className={`mode-btn preview-btn ${currentDesktopMode === 'preview' ? 'active' : ''}`}
              onClick={() => setDesktopMode(currentDesktopMode === 'preview' ? 'full' : 'preview')}
              title={
                previewEligible
                  ? 'Preview mode (full panel with split editor and live preview)'
                  : 'Preview mode is available on desktop only'
              }
              disabled={!previewEligible}
            >
              <i className="fa-regular fa-eye" />
            </button>
            {currentDesktopMode === 'preview' && (
              <button
                className="mode-btn preview-swap-btn"
                onClick={() =>
                  setPreviewEditorSide(previewEditorSide === 'left' ? 'right' : 'left')
                }
                title={`Move editor to the ${previewEditorSide === 'left' ? 'right' : 'left'}`}
              >
                <i className="fa-solid fa-left-right" />
              </button>
            )}
            {currentDesktopMode === 'preview' && (
              <button
                className={`mode-btn preview-focus-btn ${previewFocusMode ? 'active' : ''}`}
                onClick={() => setPreviewFocusMode(!previewFocusMode)}
                title={
                  previewFocusMode ? 'Exit description focus mode' : 'Enter description focus mode'
                }
                aria-label={
                  previewFocusMode ? 'Exit description focus mode' : 'Enter description focus mode'
                }
              >
                <i className={`fa-solid ${previewFocusMode ? 'fa-minimize' : 'fa-maximize'}`} />
              </button>
            )}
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
        <div
          className={`right-panel ${isDesktopPreview && previewFocusMode ? 'preview-focus-locked' : ''}`}
        >
          {showTypeManager && (
            <TypeManager
              doc={doc}
              onClose={() => setShowTypeManager(false)}
              onAddType={onAddType}
              onDeleteType={onDeleteType}
              onImportTypePack={onImportTypePack}
              onRemoveTypePack={onRemoveTypePack}
              onTogglePackType={onTogglePackType}
              onExportPackOverlay={onExportPackOverlay}
              onSetQuickActionTypes={onSetQuickActionTypes}
            />
          )}

          <div className="panel-section">
            <h3 className="panel-title">Document</h3>
            <div className="form-group">
              <label htmlFor={titleInputId}>Title</label>
              <input
                id={titleInputId}
                className="input-field"
                value={localTitle}
                onChange={handleTitleChange}
                onFocus={handleTitleFocus}
                onBlur={handleTitleBlur}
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

            {isRestoringSelection ? (
              <div className="empty-state restoring-selection-state">
                Restoring previously selected item...
              </div>
            ) : (
              <>
                {!selectedNode && !selectedEdge && (
                  <>
                    <div className="empty-state">Select a node or edge to edit its properties.</div>
                    <div className="panel-divider" />
                    <CycleDetectionPanel doc={domainDoc || null} version={version} />
                    <div className="panel-divider" />
                    {onUpdateConfiguration && (
                      <GraphConstraintsPanel
                        doc={domainDoc || null}
                        onUpdateConfiguration={onUpdateConfiguration}
                      />
                    )}
                  </>
                )}

                {selectedNode && (
                  <NodeEditor
                    key={selectedNode.id}
                    node={selectedNode}
                    onChange={onNodeChange}
                    doc={doc}
                    isDAG={graphIsDAG}
                    lineageMode={lineageMode}
                    onShowUpstream={(nodeId) => onShowLineage?.({ nodeId, direction: 'upstream' })}
                    onShowDownstream={(nodeId) =>
                      onShowLineage?.({ nodeId, direction: 'downstream' })
                    }
                    onExitLineage={onExitLineage}
                    onOpenDetails={() => onOpenDetails?.(selectedNode.id)}
                    previewMode={isDesktopPreview}
                    previewEditorSide={previewEditorSide}
                    previewFocusMode={isDesktopPreview && previewFocusMode}
                  />
                )}

                {selectedEdge && (
                  <>
                    <EdgeEditor
                      key={selectedEdge.id}
                      edge={selectedEdge as unknown as EditorEdge}
                      onChange={onEdgeChange}
                    />
                    <div className="panel-divider" />
                    <CycleDetectionPanel doc={domainDoc || null} version={version} />
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
