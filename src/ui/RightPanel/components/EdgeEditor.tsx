import type { TGraphEdge } from '../../../core/graphSchema'

export interface EdgeEditorProps {
  edge: any
  onChange: (id: string, patch: Partial<TGraphEdge>) => void
}

/**
 * Editor for edge properties (label, color, width, style)
 */
export function EdgeEditor({ edge, onChange }: EdgeEditorProps) {
  const color = edge.style?.stroke || '#667085'
  const width = edge.style?.strokeWidth || 2
  const dashed = !!(edge.style && edge.style.strokeDasharray)

  return (
    <div className="editor edge-editor">
      <div className="form-group">
        <label>ID</label>
        <code>{edge.id}</code>
      </div>

      <div className="form-group">
        <label>Label</label>
        <input
          className="input-field"
          value={edge.label ?? ''}
          onChange={(ev) => onChange(edge.id, { label: ev.target.value } as any)}
          placeholder="Edge label..."
        />
      </div>

      <div className="row">
        <div className="col form-group">
          <label>Color</label>
          <div className="color-input-wrapper">
            <input
              type="color"
              className="color-input"
              value={color}
              onChange={(ev) =>
                onChange(edge.id, {
                  style: { ...(edge.style || {}), color: ev.target.value },
                } as any)
              }
            />
          </div>
        </div>
        <div className="col form-group">
          <label>Width</label>
          <input
            type="number"
            min={1}
            max={8}
            className="input-field"
            value={width}
            onChange={(ev) =>
              onChange(edge.id, {
                style: { ...(edge.style || {}), width: Number(ev.target.value) },
              } as any)
            }
          />
        </div>
      </div>

      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={dashed}
          onChange={(ev) =>
            onChange(edge.id, {
              style: { ...(edge.style || {}), dashed: ev.target.checked },
            } as any)
          }
        />
        Dashed Line
      </label>

      <style>{`
        .edge-editor .color-input-wrapper {
          position: relative;
        }
        .edge-editor .color-input {
          width: 100%;
        }
      `}</style>
    </div>
  )
}
