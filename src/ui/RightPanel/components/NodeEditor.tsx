import { useCallback, useRef, useEffect, useState } from 'react'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import { DescriptionEditor } from './DescriptionEditor'
import { resolveNodeTypeStyle } from '../../../core/nodeTypeStyles'
import { ColorPicker } from '../../components'

import type { TGraphDoc, TGraphNode } from '../../../core/graphSchema'

/**
 * Shape of node.data properties used by the editor
 */
interface EditorNodeData {
  kind?: string
  label?: string
  description?: string
  descriptionPanelHeight?: number
  graphId?: string
  bgColor?: string
  textColor?: string
  customBgColor?: string
  customTextColor?: string
  borderColor?: string
  contentBgColor?: string
  bgOpacity?: number
}

/**
 * Shape of a node as passed to the editor
 */
interface EditorNode {
  id: string
  type: string
  data: EditorNodeData
}

export interface NodeEditorProps {
  node: EditorNode
  onChange: (id: string, patch: Partial<TGraphNode>) => void
  doc: TGraphDoc
  // Lineage props
  isDAG?: boolean
  lineageMode?: { nodeId: string; direction: 'upstream' | 'downstream' } | null
  onShowUpstream?: (nodeId: string) => void
  onShowDownstream?: (nodeId: string) => void
  onExitLineage?: () => void
  onOpenDetails?: () => void
  previewMode?: boolean
  previewEditorSide?: 'left' | 'right'
  previewFocusMode?: boolean
}

/**
 * Editor for node properties (type, label, colors, description)
 */
export function NodeEditor({
  node,
  onChange,
  doc,
  isDAG = true,
  lineageMode,
  onShowUpstream,
  onShowDownstream,
  onExitLineage,
  onOpenDetails,
  previewMode = false,
  previewEditorSide = 'left',
  previewFocusMode = false,
}: NodeEditorProps) {
  // Use ref to access current node.data without triggering callback recreation
  const nodeDataRef = useRef(node.data)
  useEffect(() => {
    nodeDataRef.current = node.data
  }, [node.data])

  // Local state for label input to prevent cursor jumping
  const [localLabel, setLocalLabel] = useState(node.data.label || '')
  const [isLabelEditing, setIsLabelEditing] = useState(false)
  const labelTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Sync label from props when not editing
  useEffect(() => {
    if (!isLabelEditing) {
      setLocalLabel(node.data.label || '')
    }
  }, [node.data.label, isLabelEditing])

  // Cleanup label timeout
  useEffect(() => {
    return () => {
      if (labelTimeoutRef.current) clearTimeout(labelTimeoutRef.current)
    }
  }, [])

  const allTypes = doc.configuration?.nodeTypes || []
  const resolvedTypeStyle = resolveNodeTypeStyle(allTypes, node.data.kind, doc.theme)
  const isReferencedGraphNode = Boolean(node.data.graphId)

  // Check if node has custom colors (not inherited from type)
  // Use customBgColor/customTextColor which are the raw values from node.data (before fallback)
  const hasCustomBg = node.data.customBgColor !== undefined
  const hasCustomText = node.data.customTextColor !== undefined
  const hasCustomColors = hasCustomBg || hasCustomText

  // Use effective colors (which include fallback to type definition)
  const bg = node.data.bgColor || resolvedTypeStyle?.bgColor || '#ffffff'
  const tc = node.data.textColor || resolvedTypeStyle?.textColor || '#111111'

  const handleTypeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const newType = e.target.value
      onChange(node.id, {
        type: newType,
        data: {
          ...nodeDataRef.current,
          kind: newType,
          // Reset overrides to inherit from new type
          bgColor: undefined,
          textColor: undefined,
        },
      })
    },
    [node.id, onChange]
  )

  const handleLabelChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      setLocalLabel(val)
      setIsLabelEditing(true)

      if (labelTimeoutRef.current) clearTimeout(labelTimeoutRef.current)

      labelTimeoutRef.current = setTimeout(() => {
        onChange(node.id, {
          label: val,
          data: { ...nodeDataRef.current, label: val },
        })
        // Don't set isLabelEditing = false here anymore
      }, INPUT_DEBOUNCE_DELAY)
    },
    [node.id, onChange]
  )

  const handleLabelFocus = useCallback(() => {
    setIsLabelEditing(true)
  }, [])

  const handleLabelBlur = useCallback(() => {
    // Clear any pending debounce
    if (labelTimeoutRef.current) {
      clearTimeout(labelTimeoutRef.current)
      labelTimeoutRef.current = null
    }
    // Flush current value to parent
    onChange(node.id, {
      label: localLabel,
      data: { ...nodeDataRef.current, label: localLabel },
    })
    setIsLabelEditing(false)
  }, [localLabel, node.id, onChange])

  const handleDescriptionChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...nodeDataRef.current, description: val } })
    },
    [node.id, onChange]
  )

  const handleDescriptionHeightChange = useCallback(
    (nextHeight: number) => {
      onChange(node.id, { data: { ...nodeDataRef.current, descriptionPanelHeight: nextHeight } })
    },
    [node.id, onChange]
  )

  const handleBgColorChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...nodeDataRef.current, bgColor: val } })
    },
    [node.id, onChange]
  )

  const handleTextColorChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...nodeDataRef.current, textColor: val } })
    },
    [node.id, onChange]
  )

  const resetToTypeDefaults = useCallback(() => {
    onChange(node.id, {
      data: {
        ...nodeDataRef.current,
        bgColor: undefined,
        textColor: undefined,
        // Also reset group-specific styling
        contentBgColor: undefined,
        bgOpacity: undefined,
        borderColor: undefined,
      },
    })
  }, [node.id, onChange])

  const handleOpenReferencedGraph = useCallback(() => {
    if (!node.data.graphId) return
    const url = new URL(window.location.href)
    url.searchParams.set('doc', node.data.graphId)
    window.location.assign(url.toString())
  }, [node.data.graphId])

  return (
    <div className="editor">
      <div className="form-group">
        <label>ID</label>
        <code>{node.id}</code>
      </div>

      {node.data.graphId && (
        <div className="form-group reference-node-group">
          <label>Referenced Graph</label>
          <code>{node.data.graphId}</code>
          <button
            className="btn-lineage btn-open-reference"
            onClick={handleOpenReferencedGraph}
            title="Open referenced graph"
          >
            Open Referenced Graph
          </button>
        </div>
      )}

      <div className="form-group">
        <label>Type</label>
        {node.type === 'group' ? (
          <div className="readonly-field">Group</div>
        ) : (
          <>
            <select
              className="input-field"
              value={node.data.kind ?? node.type}
              onChange={handleTypeChange}
            >
              {allTypes.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
            {isReferencedGraphNode && (
              <div className="field-hint remote-reference-hint">
                <span className="remote-reference-dot" />
                Remote reference is active; type still controls semantic styling.
              </div>
            )}
          </>
        )}
      </div>

      <div className="form-group">
        <label>Label</label>
        <input
          className="input-field"
          value={localLabel}
          onChange={handleLabelChange}
          onFocus={handleLabelFocus}
          onBlur={handleLabelBlur}
        />
      </div>

      <DescriptionEditor
        value={node.data.description ?? ''}
        onChange={handleDescriptionChange}
        doc={doc}
        onOpenDetails={onOpenDetails}
        previewMode={previewMode}
        previewEditorSide={previewEditorSide}
        previewFocusMode={previewFocusMode}
        height={node.data.descriptionPanelHeight}
        onHeightChange={handleDescriptionHeightChange}
      />

      {/* Node/Header Colors */}
      <div className="color-section">
        {node.type === 'group' && <div className="color-section-label">Header</div>}
        <div className="row color-row">
          <ColorPicker
            label="Background"
            value={bg}
            onChange={handleBgColorChange}
            showCustomIndicator={hasCustomBg}
            customIndicatorTitle="Custom color (overrides type)"
          />
          <ColorPicker
            label="Font Color"
            value={tc}
            onChange={handleTextColorChange}
            showCustomIndicator={hasCustomText}
            customIndicatorTitle="Custom color (overrides type)"
          />
        </div>
      </div>

      {/* Group-specific styling options */}
      {node.type === 'group' && (
        <div className="color-section">
          <div className="color-section-label">Group</div>
          <div className="row color-row">
            <ColorPicker
              label="Background"
              value={node.data.contentBgColor || 'transparent'}
              onChange={(val) =>
                onChange(node.id, { data: { ...nodeDataRef.current, contentBgColor: val } })
              }
              showCustomIndicator={!!node.data.contentBgColor}
              customIndicatorTitle="Group content area background"
            />
            <div className="col form-group">
              <label>
                Transparency
                <span className="opacity-value">
                  {Math.round((node.data.bgOpacity ?? 0.5) * 100)}%
                </span>
              </label>
              <div style={{ height: '44px', display: 'flex', alignItems: 'center' }}>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={Math.round((node.data.bgOpacity ?? 0.5) * 100)}
                  onChange={(e) =>
                    onChange(node.id, {
                      data: { ...nodeDataRef.current, bgOpacity: Number(e.target.value) / 100 },
                    })
                  }
                  className="setting-slider"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {hasCustomColors && (
        <button
          className="btn-reset-colors"
          onClick={resetToTypeDefaults}
          title="Remove custom colors and inherit from type definition"
        >
          Reset to Type Defaults
        </button>
      )}

      {/* Lineage Actions - only for non-group nodes */}
      {(onShowUpstream || onShowDownstream) && node.type !== 'group' && (
        <div className="lineage-actions">
          <div className="lineage-label">Lineage</div>
          <div className="lineage-buttons">
            {onShowUpstream && (
              <button
                className={`btn-lineage ${lineageMode?.nodeId === node.id && lineageMode?.direction === 'upstream' ? 'active' : ''}`}
                onClick={() => {
                  if (lineageMode?.nodeId === node.id && lineageMode?.direction === 'upstream') {
                    onExitLineage?.()
                  } else {
                    onShowUpstream(node.id)
                  }
                }}
                disabled={!isDAG}
                title={
                  isDAG
                    ? 'Show all upstream dependencies'
                    : 'Graph has cycles - lineage view unavailable'
                }
              >
                ⬆ Upstream
              </button>
            )}
            {onShowDownstream && (
              <button
                className={`btn-lineage ${lineageMode?.nodeId === node.id && lineageMode?.direction === 'downstream' ? 'active' : ''}`}
                onClick={() => {
                  if (lineageMode?.nodeId === node.id && lineageMode?.direction === 'downstream') {
                    onExitLineage?.()
                  } else {
                    onShowDownstream(node.id)
                  }
                }}
                disabled={!isDAG}
                title={
                  isDAG
                    ? 'Show all downstream dependents'
                    : 'Graph has cycles - lineage view unavailable'
                }
              >
                ⬇ Downstream
              </button>
            )}
          </div>
          {!isDAG && <div className="lineage-warning">Graph contains cycles</div>}
        </div>
      )}

      <style>{`
        .readonly-field {
          padding: 8px 12px;
          background: var(--bg, #f5f5f5);
          border: 1px solid var(--border, #ddd);
          border-radius: 4px;
          color: var(--ink, #333);
          font-size: 14px;
        }
        .field-hint {
          margin-top: 6px;
          font-size: 11px;
          color: var(--text-muted, #666);
        }
        .remote-reference-hint {
          color: #047857;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .remote-reference-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #10b981;
          flex-shrink: 0;
        }
        .custom-indicator {
          margin-left: 4px;
          font-size: 10px;
          color: var(--accent);
          opacity: 0.8;
        }
        .btn-reset-colors {
          width: 100%;
          margin-top: 8px;
          padding: 6px 12px;
          font-size: 12px;
          background: transparent;
          border: 1px dashed var(--border);
          border-radius: 4px;
          color: var(--text-muted);
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .btn-reset-colors:hover {
          background: var(--panel);
          border-style: solid;
          color: var(--ink);
        }
        
        /* Color Section Headers */
        .color-section {
          margin-top: 12px;
        }
        .color-section:first-of-type {
          margin-top: 0;
        }
        .color-section-label {
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted, #666);
          text-transform: uppercase;
          letter-spacing: 0.5px;
          margin-bottom: 6px;
        }
        
        /* Slider styling - matches LayoutSettings */
        .setting-slider {
          width: 100%;
          height: 6px;
          cursor: pointer;
          accent-color: #16a34a;
          border-radius: 3px;
        }
        .opacity-value {
          margin-left: 4px;
          font-size: 11px;
          font-weight: 600;
          color: var(--ink, #333);
        }
        /* Lineage Actions */
        .lineage-actions {
          margin-top: 16px;
          padding-top: 16px;
          border-top: 1px solid var(--border, #ddd);
        }
        .lineage-label {
          font-size: 12px;
          font-weight: 500;
          color: var(--text-muted, #666);
          margin-bottom: 8px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .lineage-buttons {
          display: flex;
          gap: 8px;
        }
        .btn-lineage {
          flex: 1;
          padding: 8px 12px;
          font-size: 13px;
          font-weight: 500;
          background: var(--panel, #fff);
          border: 1px solid var(--border, #ddd);
          border-radius: 6px;
          color: var(--ink, #333);
          cursor: pointer;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
        }
        .btn-lineage:hover:not(:disabled) {
          background: var(--bg, #f5f5f5);
          border-color: var(--accent, #3b82f6);
          color: var(--accent, #3b82f6);
        }
        .btn-lineage:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .btn-lineage.active {
          background: linear-gradient(135deg, #1e3a8a, #3b82f6);
          border-color: #3b82f6;
          color: white;
          box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
        }
        .btn-lineage.active:hover:not(:disabled) {
          background: linear-gradient(135deg, #1e40af, #60a5fa);
          color: white;
        }
        .lineage-warning {
          margin-top: 6px;
          font-size: 11px;
          color: var(--warning, #f59e0b);
          font-style: italic;
        }
        .reference-node-group {
          gap: 8px;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
        }
        .btn-open-reference {
          width: 100%;
          background: linear-gradient(135deg, #047857, #059669);
          border-color: #047857;
          color: #ecfdf5;
        }
        .btn-open-reference:hover:not(:disabled) {
          background: linear-gradient(135deg, #065f46, #047857);
          border-color: #065f46;
          color: #ecfdf5;
        }
      `}</style>
    </div>
  )
}
