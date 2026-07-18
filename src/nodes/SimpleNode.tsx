import { Handle, Position, type NodeProps } from '@xyflow/react'
import { memo } from 'react'

import { ALL_COMPACT_HANDLE_BITS, COMPACT_HANDLE_BITS } from '../ui/utils/compactHandles'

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

const compactDirectionalHandles = [
  {
    bit: COMPACT_HANDLE_BITS.sourceTop,
    id: 'source-top',
    position: Position.Top,
    style: compactTopSourceStyle,
    type: 'source' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.targetTop,
    id: 'target-top',
    position: Position.Top,
    style: compactTopTargetStyle,
    type: 'target' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.targetRight,
    id: 'target-right',
    position: Position.Right,
    style: compactRightTargetStyle,
    type: 'target' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.sourceRight,
    id: 'source-right',
    position: Position.Right,
    style: compactRightSourceStyle,
    type: 'source' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.sourceBottom,
    id: 'source-bottom',
    position: Position.Bottom,
    style: compactBottomSourceStyle,
    type: 'source' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.targetBottom,
    id: 'target-bottom',
    position: Position.Bottom,
    style: compactBottomTargetStyle,
    type: 'target' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.sourceLeft,
    id: 'source-left',
    position: Position.Left,
    style: compactLeftSourceStyle,
    type: 'source' as const,
  },
  {
    bit: COMPACT_HANDLE_BITS.targetLeft,
    id: 'target-left',
    position: Position.Left,
    style: compactLeftTargetStyle,
    type: 'target' as const,
  },
]

/**
 * A lightweight node component for zoomed-out views (Contextual Zoom)
 * Renders minimal DOM structure to improve performance with consistent styling
 */
export const SimpleNode = memo(function SimpleNode({ data, selected }: NodeProps<AppNode>) {
  const background = data.renderBgColor || data.bgColor || '#f8fafc'
  const color = data.renderTextColor || data.textColor || '#334155'
  const borderColor = data.renderBorderColor || data.borderColor || '#cbd5e1'
  const compactHandleMask =
    typeof data.compactHandleMask === 'number' ? data.compactHandleMask : ALL_COMPACT_HANDLE_BITS

  return (
    <div
      data-compact-node="true"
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

      {compactDirectionalHandles.map((handle) =>
        (compactHandleMask & handle.bit) !== 0 ? (
          <Handle
            key={handle.id}
            type={handle.type}
            position={handle.position}
            id={handle.id}
            style={handle.style}
          />
        ) : null
      )}
    </div>
  )
})
