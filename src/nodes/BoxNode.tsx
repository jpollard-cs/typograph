import { memo } from 'react'
import { Handle, Position, NodeToolbar } from '@xyflow/react'

type Props = { 
  data: { 
    label: string, 
    kind: string, 
    description?: string,
    bgColor?: string,
    textColor?: string,
    addNeighbor?: (kind: string, fromId: string, side: 'left'|'right'|'top'|'bottom') => void,
    id?: string
  },
  selected?: boolean,
  id: string
}

const badgeFor = (kind: string) => {
  switch(kind){
    case 'agent': return '🤖'
    case 'service': return '🧩'
    case 'tool': return '🛠️'
    case 'repo': return '📦'
    case 'queue': return '📬'
    case 'storage': return '💾'
    case 'domain': return '🏷️'
    case 'eventbus': return '⚡'
    default: return '⬚'
  }
}

export const BoxNode = memo(({ data, selected, id }: Props) => {
  const bg = data.bgColor
  const style: React.CSSProperties = { background: bg }

  return (
    <div className={`node-box kind-${data.kind}`} style={style}>
      <NodeToolbar isVisible={!!selected} position="top">
        <button onClick={() => data.addNeighbor && data.addNeighbor('service', id, 'right')}>+ Service</button>
        <button onClick={() => data.addNeighbor && data.addNeighbor('tool', id, 'right')}>+ Tool</button>
        <button onClick={() => data.addNeighbor && data.addNeighbor('repo', id, 'left')}>+ Repo</button>
        <button onClick={() => data.addNeighbor && data.addNeighbor('queue', id, 'bottom')}>+ Queue</button>
      </NodeToolbar>
      <div className="node-header" style={{ color: data.textColor }}>
        <span className="emoji">{badgeFor(data.kind)}</span>
        <span className="label">{data.label}</span>
      </div>
      {data.description && <div className="desc">{data.description}</div>}
      <Handle type="source" position={Position.Right} />
      <Handle type="target" position={Position.Left} />
    </div>
  )
})
