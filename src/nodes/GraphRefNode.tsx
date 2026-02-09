import { Handle, Position, NodeToolbar } from '@xyflow/react'
import { memo, useEffect, useState } from 'react'

import nodeStyles from './BoxNode/styles/node.module.css'
import { documentRegistry } from '../modules/diagram/application/services/DocumentRegistryService'

type Props = {
  data: {
    label: string
    graphId?: string
    bgColor?: string
    textColor?: string
    onDeleteNode?: (id: string) => void
  }
  id: string
  selected?: boolean
}

export const GraphRefNode = memo(({ data, id, selected }: Props) => {
  const [docTitle, setDocTitle] = useState<string>(data.label || 'Unknown Graph')

  useEffect(() => {
    if (!data.graphId) return

    // Initial load
    const updateTitle = () => {
      const doc = documentRegistry.get(data.graphId!)
      if (doc) setDocTitle(doc.title)
    }

    updateTitle()

    // Subscribe to changes
    const unsubscribe = documentRegistry.subscribe(() => updateTitle())
    return unsubscribe
  }, [data.graphId])

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (data.graphId) {
      // Navigate to the graph
      // We use window.location search update
      const url = new URL(window.location.href)
      url.searchParams.set('doc', data.graphId)
      window.location.href = url.toString()
    }
  }

  return (
    <div
      className={`node-box graph-ref ${selected ? nodeStyles['group-selected'] : ''}`}
      style={{
        background: data.bgColor || '#f0fdf4', // Light green default for graphs
        borderColor: selected ? '#22c55e' : '#86efac',
        color: data.textColor || '#14532d',
        padding: '12px',
        borderRadius: '8px',
        borderWidth: '2px',
        borderStyle: 'solid',
        minWidth: '150px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        cursor: 'pointer',
      }}
      onDoubleClick={handleDoubleClick}
    >
      <NodeToolbar isVisible={!!selected} position={Position.Top}>
        <button onClick={() => data.onDeleteNode && data.onDeleteNode(id)}>Delete</button>
      </NodeToolbar>

      <div style={{ fontSize: '24px' }}>
        <i className="fa-solid fa-diagram-project" />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span
          style={{ fontSize: '10px', textTransform: 'uppercase', opacity: 0.7, fontWeight: 700 }}
        >
          Generated Graph
        </span>
        <span style={{ fontWeight: 600 }}>{docTitle}</span>
      </div>

      {/* Standard Handles */}
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
      <Handle type="target" position={Position.Top} />
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
})
