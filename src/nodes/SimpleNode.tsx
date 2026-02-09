import { Position } from '@xyflow/react'
import { Handle } from '@xyflow/react'
import { memo } from 'react'

export interface SimpleNodeProps {
  data: {
    label: string
  }
}

/**
 * A lightweight node component for zoomed-out views (Contextual Zoom)
 * Renders minimal DOM structure to improve performance with consistent styling
 */
export const SimpleNode = memo(({ data }: SimpleNodeProps) => {
  return (
    <div
      style={{
        width: 260,
        height: 60,
        borderRadius: 8,
        background: '#f8fafc',
        border: '1px solid #cbd5e1',
        display: 'flex',
        alignItems: 'center',
        padding: '0 12px',
        fontSize: 14,
        fontWeight: 500,
        color: '#334155',
        boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
      }}
    >
      <div
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: '#94a3b8',
          marginRight: 10,
        }}
      />
      <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {data.label}
      </div>

      {/* Handles - Must match BoxNode exactly for edges to work */}
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
      <Handle type="target" position={Position.Left} style={{ opacity: 0 }} />

      {/* TOP */}
      <Handle
        type="source"
        position={Position.Top}
        id="source-top"
        style={{ left: '60%', opacity: 0 }}
      />
      <Handle
        type="target"
        position={Position.Top}
        id="target-top"
        style={{ left: '40%', opacity: 0 }}
      />

      {/* RIGHT */}
      <Handle
        type="target"
        position={Position.Right}
        id="target-right"
        style={{ top: '30%', opacity: 0 }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="source-right"
        style={{ top: '70%', opacity: 0 }}
      />

      {/* BOTTOM */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="source-bottom"
        style={{ left: '60%', opacity: 0 }}
      />
      <Handle
        type="target"
        position={Position.Bottom}
        id="target-bottom"
        style={{ left: '40%', opacity: 0 }}
      />

      {/* LEFT */}
      <Handle
        type="source"
        position={Position.Left}
        id="source-left"
        style={{ top: '70%', opacity: 0 }}
      />
      <Handle
        type="target"
        position={Position.Left}
        id="target-left"
        style={{ top: '30%', opacity: 0 }}
      />
    </div>
  )
})
