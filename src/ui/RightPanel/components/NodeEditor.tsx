import { DescriptionEditor } from './DescriptionEditor'
import { ColorPicker } from '../../components'

import type { TGraphDoc, TGraphNode } from '../../../core/graphSchema'

export interface NodeEditorProps {
  node: any
  onChange: (id: string, patch: Partial<TGraphNode>) => void
  doc: TGraphDoc
}

/**
 * Editor for node properties (type, label, colors, description)
 */
export function NodeEditor({ node, onChange, doc }: NodeEditorProps) {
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

  const resetToTypeDefaults = () => {
    onChange(node.id, {
      data: {
        ...node.data,
        bgColor: undefined,
        textColor: undefined,
      },
    })
  }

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
          <select
            className="input-field"
            value={node.data.kind}
            onChange={(e) => {
              const newType = e.target.value
              onChange(node.id, {
                type: newType as any,
                data: {
                  ...node.data,
                  kind: newType,
                  // Reset overrides to inherit from new type
                  bgColor: undefined,
                  textColor: undefined,
                },
              })
            }}
          >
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
        <input
          className="input-field"
          value={node.data.label}
          onChange={(e) =>
            onChange(node.id, {
              label: e.target.value,
              data: { ...node.data, label: e.target.value },
            })
          }
        />
      </div>

      <DescriptionEditor
        value={node.data.description ?? ''}
        onChange={(val) => onChange(node.id, { data: { ...node.data, description: val } })}
        doc={doc}
      />

      <div className="row color-row">
        <ColorPicker
          label="Background"
          value={bg}
          onChange={(val) => onChange(node.id, { data: { ...node.data, bgColor: val } })}
          showCustomIndicator={hasCustomBg}
          customIndicatorTitle="Custom color (overrides type)"
        />
        <ColorPicker
          label="Text Color"
          value={tc}
          onChange={(val) => onChange(node.id, { data: { ...node.data, textColor: val } })}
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
      `}</style>
    </div>
  )
}
