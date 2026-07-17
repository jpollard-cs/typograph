import { BaseEdge, getStraightPath, type EdgeProps } from '@xyflow/react'
import { memo } from 'react'

type SimpleEdgeProps = EdgeProps & { markerStart?: EdgeProps['markerEnd'] }

export const SimpleEdge = memo(function SimpleEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  markerEnd,
  markerStart,
  style,
}: SimpleEdgeProps) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY })

  return <BaseEdge path={path} markerEnd={markerEnd} markerStart={markerStart} style={style} />
})
