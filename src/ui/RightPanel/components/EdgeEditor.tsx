import { useState, useEffect, useRef, useCallback } from 'react'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import { ColorPicker } from '../../components/ColorPicker'

import type { TGraphEdge } from '../../../core/graphSchema'
import type { ReactNode } from 'react'

/**
 * Shape of edge style properties
 * Note: strokeWidth uses string | number to match CSSProperties from ReactFlow
 */
interface EdgeStyle {
  stroke?: string
  color?: string
  strokeWidth?: string | number
  width?: string | number
  strokeDasharray?: string
  animated?: boolean
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
  type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
}

/**
 * Shape of edge data properties
 */
interface EdgeData {
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
  pathType?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
}

/**
 * Shape of an edge as passed to the editor
 * Accepts string or ReactNode for label to work with both domain edges and ReactFlow edges
 */
export interface EditorEdge {
  id: string
  label?: string | ReactNode
  style?: EdgeStyle
  data?: EdgeData
  animated?: boolean
}

/**
 * Domain style patch shape
 */
interface DomainStylePatch {
  color?: string
  width?: number
  dashed?: boolean
  animated?: boolean
  type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
}

export interface EdgeEditorProps {
  edge: EditorEdge
  onChange: (id: string, patch: Partial<TGraphEdge>) => void
}

/**
 * Editor for edge properties (label, color, width, style)
 */
export function EdgeEditor({ edge, onChange }: EdgeEditorProps) {
  // Local state for label input to prevent cursor jumping
  const [localLabel, setLocalLabel] = useState(typeof edge.label === 'string' ? edge.label : '')
  const [isLabelEditing, setIsLabelEditing] = useState(false)
  const labelTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Sync label from props when not editing
  useEffect(() => {
    if (!isLabelEditing) {
      setLocalLabel(typeof edge.label === 'string' ? edge.label : '')
    }
  }, [edge.label, isLabelEditing])

  // Cleanup label timeout
  useEffect(() => {
    return () => {
      if (labelTimeoutRef.current) clearTimeout(labelTimeoutRef.current)
    }
  }, [])

  // Handle label change with debounce
  const handleLabelChange = useCallback(
    (ev: React.ChangeEvent<HTMLInputElement>) => {
      const val = ev.target.value
      setLocalLabel(val)
      setIsLabelEditing(true)

      if (labelTimeoutRef.current) clearTimeout(labelTimeoutRef.current)

      labelTimeoutRef.current = setTimeout(() => {
        onChange(edge.id, { label: val })
        // Don't set isLabelEditing = false here anymore
      }, INPUT_DEBOUNCE_DELAY)
    },
    [edge.id, onChange]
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
    onChange(edge.id, { label: localLabel })
    setIsLabelEditing(false)
  }, [localLabel, edge.id, onChange])

  // Edge comes from ReactFlow format (stroke/strokeWidth) but we need to map to domain format (color/width)
  // Arrow direction is stored in edge.data.arrowDirection for SmartEdge
  const color = edge.style?.stroke || edge.style?.color || '#667085'
  const width = edge.style?.strokeWidth || edge.style?.width || 2
  const dashed = !!(edge.style && edge.style.strokeDasharray)
  // Arrow direction is in data for SmartEdge (from toRFEdge), fallback to style for domain edges
  const arrowDirection = edge.data?.arrowDirection || edge.style?.arrowDirection || 'to-target'
  const pathType = edge.data?.pathType || edge.style?.type || 'default'

  // Helper to construct domain style from RF edge state + override
  const getDomainStyle = (override: Partial<DomainStylePatch>): DomainStylePatch => {
    // Start with values from edge props - coerce string widths to numbers
    const widthValue = edge.style?.strokeWidth || edge.style?.width
    const baseStyle: DomainStylePatch = {
      color: edge.style?.stroke || edge.style?.color,
      width: typeof widthValue === 'string' ? parseInt(widthValue, 10) || undefined : widthValue,
      dashed: !!(edge.style && edge.style.strokeDasharray),
      animated: edge.animated ?? edge.style?.animated ?? true,
      type: edge.data?.pathType || edge.style?.type,
    }

    // Only include arrowDirection from edge if it's explicitly set
    const currentArrowDirection = edge.data?.arrowDirection || edge.style?.arrowDirection
    if (currentArrowDirection) {
      baseStyle.arrowDirection = currentArrowDirection
    }

    // Apply override - this should always win
    const result = { ...baseStyle, ...override }

    // Debug log to trace what's being sent
    console.log('[EdgeEditor] getDomainStyle result:', result)

    return result
  }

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
          value={localLabel}
          onChange={handleLabelChange}
          onFocus={handleLabelFocus}
          onBlur={handleLabelBlur}
          placeholder="Edge label..."
        />
      </div>

      <div className="row">
        <div className="col form-group">
          <label>Color</label>
          <div className="color-input-wrapper">
            <ColorPicker
              label=""
              className="edge-color-picker"
              value={color}
              onChange={(newColor) =>
                onChange(edge.id, {
                  style: getDomainStyle({ color: newColor }),
                })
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
                style: getDomainStyle({ width: Number(ev.target.value) }),
              })
            }
          />
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="arrow-direction-select">Arrow Direction</label>
        <select
          id="arrow-direction-select"
          className="input-field"
          value={arrowDirection}
          onChange={(ev) => {
            const newDirection = ev.target.value as 'to-target' | 'to-source' | 'both' | 'none'
            console.log('[EdgeEditor] Arrow direction changing to:', newDirection)
            const styleUpdate = getDomainStyle({ arrowDirection: newDirection })
            console.log('[EdgeEditor] Style update with arrowDirection:', styleUpdate)
            onChange(edge.id, { style: styleUpdate })
          }}
        >
          <option value="to-target">To Target (→)</option>
          <option value="to-source">To Source (←)</option>
          <option value="both">Both (↔)</option>
          <option value="none">None</option>
        </select>
      </div>

      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={dashed}
          onChange={(ev) =>
            onChange(edge.id, {
              style: getDomainStyle({ dashed: ev.target.checked }),
            })
          }
        />
        Dashed Line
      </label>

      <label className="checkbox-label" style={{ marginTop: 8 }}>
        <input
          type="checkbox"
          checked={edge.animated ?? edge.style?.animated ?? false}
          onChange={(ev) =>
            onChange(edge.id, {
              style: getDomainStyle({ animated: ev.target.checked }),
            })
          }
        />
        Animated
      </label>

      <div className="form-group" style={{ marginTop: 12 }}>
        <label htmlFor="edge-type-select">Edge Type</label>
        <select
          id="edge-type-select"
          className="input-field"
          value={pathType}
          onChange={(ev) => {
            const newType = ev.target.value as
              | 'default'
              | 'straight'
              | 'step'
              | 'smoothstep'
              | 'bezier'
            onChange(edge.id, {
              style: getDomainStyle({ type: newType }),
            })
          }}
        >
          <option value="default">Default (Bezier)</option>
          <option value="straight">Straight</option>
          <option value="step">Step</option>
          <option value="smoothstep">Smooth Step</option>
          <option value="bezier">Bezier</option>
        </select>
      </div>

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
