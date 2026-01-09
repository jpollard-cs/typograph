import { useCallback } from 'react'

import { DescriptionEditor } from './DescriptionEditor'
import { ColorPicker } from '../../components'

import type { TGraphDoc, TGraphNode } from '../../../core/graphSchema'

/**
 * Shape of node.data properties used by the editor
 */
interface EditorNodeData {
  kind?: string
  label?: string
  description?: string
  bgColor?: string
  textColor?: string
  customBgColor?: string
  customTextColor?: string
  borderColor?: string
  contentBgColor?: string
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
}: NodeEditorProps) {
  const allTypes = doc.configuration?.nodeTypes || []
  const typeDef = allTypes.find((t) => t.type === node.data.kind)

  // Check if node has custom colors (not inherited from type)
  // Use customBgColor/customTextColor which are the raw values from node.data (before fallback)
  const hasCustomBg = node.data.customBgColor !== undefined
  const hasCustomText = node.data.customTextColor !== undefined
  const hasCustomColors = hasCustomBg || hasCustomText

  // Use effective colors (which include fallback to type definition)
  const bg = node.data.bgColor || typeDef?.style?.bgColor || '#ffffff'
  const tc = node.data.textColor || typeDef?.style?.textColor || '#111111'

  const handleTypeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const newType = e.target.value
      onChange(node.id, {
        type: newType,
        data: {
          ...node.data,
          kind: newType,
          // Reset overrides to inherit from new type
          bgColor: undefined,
          textColor: undefined,
        },
      })
    },
    [node.id, node.data, onChange]
  )

  const handleLabelChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(node.id, {
        label: e.target.value,
        data: { ...node.data, label: e.target.value },
      })
    },
    [node.id, node.data, onChange]
  )

  const handleDescriptionChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...node.data, description: val } })
    },
    [node.id, node.data, onChange]
  )

  const handleBgColorChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...node.data, bgColor: val } })
    },
    [node.id, node.data, onChange]
  )

  const handleTextColorChange = useCallback(
    (val: string) => {
      onChange(node.id, { data: { ...node.data, textColor: val } })
    },
    [node.id, node.data, onChange]
  )

  const resetToTypeDefaults = useCallback(() => {
    onChange(node.id, {
      data: {
        ...node.data,
        bgColor: undefined,
        textColor: undefined,
      },
    })
  }, [node.id, node.data, onChange])

  return (
    <div className="editor">
      <div className="form-group">
        <label>ID</label>
        <code>{node.id}</code>
      </div>

      <div className="form-group">
        <label>Type</label>
        {node.type === 'group' ? (
          <div className="readonly-field">Group</div>
        ) : (
          <select className="input-field" value={node.data.kind} onChange={handleTypeChange}>
            {allTypes.map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="form-group">
        <label>Label</label>
        <input className="input-field" value={node.data.label} onChange={handleLabelChange} />
      </div>

      <DescriptionEditor
        value={node.data.description ?? ''}
        onChange={handleDescriptionChange}
        doc={doc}
      />

      <div className="row color-row">
        <ColorPicker
          label="Background"
          value={bg}
          onChange={handleBgColorChange}
          showCustomIndicator={hasCustomBg}
          customIndicatorTitle="Custom color (overrides type)"
        />
        <ColorPicker
          label="Text Color"
          value={tc}
          onChange={handleTextColorChange}
          showCustomIndicator={hasCustomText}
          customIndicatorTitle="Custom color (overrides type)"
        />
      </div>
      {node.type === 'group' && (
        <>
          <div className="row color-row" style={{ marginTop: '8px' }}>
            <ColorPicker
              label="Border"
              value={node.data.borderColor || bg}
              onChange={(val) => onChange(node.id, { data: { ...node.data, borderColor: val } })}
              showCustomIndicator={!!node.data.borderColor}
              customIndicatorTitle="Custom border color"
            />
            <ColorPicker
              label="Content BG"
              value={node.data.contentBgColor || 'transparent'}
              onChange={(val) => onChange(node.id, { data: { ...node.data, contentBgColor: val } })}
              showCustomIndicator={!!node.data.contentBgColor}
              customIndicatorTitle="Content area background"
            />
          </div>
        </>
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

      {/* Lineage Actions */}
      {(onShowUpstream || onShowDownstream) && (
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
          color: var(--text, #333);
          font-size: 14px;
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
          color: var(--text);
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
          color: var(--text, #333);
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
      `}</style>
    </div>
  )
}
