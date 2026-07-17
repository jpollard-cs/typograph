import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import type { AppNode } from '../types/reactflow'

const compactHandleStyle = { opacity: 0 }
const compactTopSourceStyle = { left: '60%', opacity: 0 }
const compactTopTargetStyle = { left: '40%', opacity: 0 }
const compactRightTargetStyle = { top: '30%', opacity: 0 }
const compactRightSourceStyle = { top: '70%', opacity: 0 }
const compactBottomSourceStyle = { left: '60%', opacity: 0 }
const compactBottomTargetStyle = { left: '40%', opacity: 0 }
const compactLeftSourceStyle = { top: '70%', opacity: 0 }
const compactLeftTargetStyle = { top: '30%', opacity: 0 }

/**
 * A lightweight node component for zoomed-out views (Contextual Zoom)
 * Renders minimal DOM structure to improve performance with consistent styling
 */
export const SimpleNode = memo(function SimpleNode({ data, selected }: NodeProps<AppNode>) {
  const background = data.renderBgColor || data.bgColor || '#f8fafc'
  const color = data.renderTextColor || data.textColor || '#334155'
  const borderColor = data.renderBorderColor || data.borderColor || '#cbd5e1'

  return (
    <div
      title={data.label}
      style={{
        width: 144,
        height: 40,
        borderRadius: 6,
        background,
        border: `1px solid ${borderColor}`,
        display: 'flex',
        alignItems: 'center',
        padding: '0 10px',
        fontSize: 12,
        fontWeight: 600,
        color,
        boxShadow: selected ? '0 0 0 2px var(--accent)' : '0 1px 2px rgba(0,0,0,0.08)',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: borderColor,
          marginRight: 8,
          flex: '0 0 auto',
        }}
      />
      <div
        style={{
          minWidth: 0,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {data.label}
      </div>

      {/* Handles - Must match BoxNode exactly for edges to work */}
      <Handle type="source" position={Position.Right} style={compactHandleStyle} />
      <Handle type="target" position={Position.Left} style={compactHandleStyle} />

      {/* TOP */}
      <Handle type="source" position={Position.Top} id="source-top" style={compactTopSourceStyle} />
      <Handle type="target" position={Position.Top} id="target-top" style={compactTopTargetStyle} />

      {/* RIGHT */}
      <Handle
        type="target"
        position={Position.Right}
        id="target-right"
        style={compactRightTargetStyle}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="source-right"
        style={compactRightSourceStyle}
      />

      {/* BOTTOM */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="source-bottom"
        style={compactBottomSourceStyle}
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="target-bottom"
        style={compactBottomTargetStyle}
      />

      {/* LEFT */}
      <Handle
        type="source"
        position={Position.Left}
        id="source-left"
        style={compactLeftSourceStyle}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        style={compactLeftTargetStyle}
      />
    </div>
  )
})
