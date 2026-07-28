import { NodeProps, NodeResizer, useStore, Node, Handle, Position } from '@xyflow/react'
import { memo, useMemo } from 'react'

import styles from './styles/group-node.module.css'

interface GroupNodeData extends Record<string, unknown> {
  label: string
  isGroupSelected?: boolean
  isDragTarget?: boolean
  isDragLeaving?: boolean
  nestingDepth?: number
  onResize?: (width: number, height: number) => void
  description?: string
  borderColor?: string
  customBgColor?: string
  customTextColor?: string
  contentBgColor?: string
  bgOpacity?: number
  width?: number
  height?: number
  readOnly?: boolean
}

/**
 * Helper to calculate bounds of nodes
 * Handles negative coordinates by finding the true min/max extent
 */
function getNodesBounds(nodes: Node[]) {
  if (nodes.length === 0) return { x: 0, y: 0, width: 0, height: 0 }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const node of nodes) {
    const x = node.position.x
    const y = node.position.y
    // CRITICAL: Trust explicit width/height if available (for Groups), fallback to measured (for auto-sized nodes)
    // We also check data.width/height as 'width' prop might be undefined in some store states
    const data = node.data as GroupNodeData & { isEscaping?: boolean }

    // Skip nodes that are currently escaping (detaching)
    // This prevents the group from visually expanding to follow them, enabling detachment
    if (data.isEscaping) continue

    const w = Math.max(node.measured?.width ?? 0, node.width ?? 0, data.width ?? 0)
    const h = Math.max(node.measured?.height ?? 0, node.height ?? 0, data.height ?? 0)

    if (x < minX) minX = x
    if (y < minY) minY = y
    // Use absolute extent for max check
    if (x + w > maxX) maxX = x + w
    if (y + h > maxY) maxY = y + h
  }

  // If minX is negative (e.g. child dragged left), we accept it.
  // The 'width' returned is the full span from minX to maxX.
  return {
    x: minX === Infinity ? 0 : minX,
    y: minY === Infinity ? 0 : minY,
    width: maxX - minX,
    height: maxY - minY,
  }
}

/**
 * GroupNode - A container node for subgraphs/grouped nodes
 * Implementation: "Labeled Group" style with restricted drag handle and Internal Auto-Resize.
 */
export const GroupNode = memo(({ id, data: rawData, selected }: NodeProps) => {
  const data = rawData as GroupNodeData

  const isDragTarget = data.isDragTarget
  const isDragLeaving = data.isDragLeaving
  const nestingDepth = data.nestingDepth || 0
  const onResize = data.onResize

  const description = data.description

  // Select children of this group from internal store
  // We use a selector to avoid unnecessary re-renders
  const childNodes = useStore(
    // CRITICAL: Include dragging nodes so the group expands dynamically AS you drag
    (s) => s.nodes.filter((n) => n.parentId === id),
    (a, b) =>
      a.length === b.length &&
      a.every(
        (n, i) =>
          n.id === b[i].id &&
          n.position.x === b[i].position.x &&
          n.position.y === b[i].position.y &&
          n.width === b[i].width &&
          n.height === b[i].height &&
          (n.data as GroupNodeData).width === (b[i].data as GroupNodeData).width &&
          (n.data as GroupNodeData).height === (b[i].data as GroupNodeData).height
      )
  )

  // Calculate required dimensions
  const minDimensions = useMemo(() => {
    if (childNodes.length === 0) return { width: 200, height: 150 }

    // Calculate bounds of children relative to parent
    const bounds = getNodesBounds(childNodes)

    // PADDING
    const PADDING = 20

    // Required Width = Max(Child Right Edge) + Padding
    const requiredWidth = bounds.x + bounds.width + PADDING
    // Required Height = Max(Child Bottom Edge) + Padding
    const requiredHeight = bounds.y + bounds.height + PADDING

    return {
      width: Math.max(200, requiredWidth),
      height: Math.max(150, requiredHeight),
    }
  }, [childNodes])

  const customContentFill = data.contentBgColor || data.customBgColor
  const contentOpacity = Math.round((data.bgOpacity ?? 0.45) * 100)

  return (
    <div
      className={`${styles['group-node']} ${selected ? styles.selected : ''} ${nestingDepth > 0 ? styles['group-nested'] : ''} ${isDragTarget ? styles['drag-target'] : ''} ${isDragLeaving ? styles['drag-leaving'] : ''}`}
      style={{
        borderColor: data.borderColor || data.customBgColor || undefined,
        // Use CSS minWidth/minHeight for IMMEDIATE visual resize
        minWidth: minDimensions.width,
        minHeight: minDimensions.height,
      }}
    >
      <NodeResizer
        minWidth={minDimensions.width}
        minHeight={minDimensions.height}
        isVisible={!data.readOnly && selected}
        lineClassName={styles.resizer}
        handleClassName={styles['resizer-handle']}
        onResizeEnd={(_, params) => {
          if (onResize) {
            onResize(params.width, params.height)
          }
        }}
      />

      {/* Header: The ONLY draggable area. Class 'group-drag-handle' is referenced in App.tsx */}
      <div
        className={`${styles.header} group-drag-handle`}
        style={{
          backgroundColor: data.customBgColor
            ? `color-mix(in srgb, ${data.customBgColor}, transparent ${100 - Math.round((data.bgOpacity ?? 0.5) * 100)}%)`
            : undefined,
          color: data.customTextColor || undefined,
        }}
      >
        <div
          style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, marginRight: 8 }}
        >
          <div
            className={styles.label}
            style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {data.label}
          </div>
        </div>

        {description && (
          <div className={styles.description} title={description}>
            {description}
          </div>
        )}
      </div>

      {/* Content: Non-draggable container for children.
          Default fill comes from CSS theme tokens (--bg-subtle); only override when customized. */}
      <div
        className={styles.content}
        style={
          customContentFill
            ? {
                backgroundColor: `color-mix(in srgb, ${customContentFill}, transparent ${100 - contentOpacity}%)`,
              }
            : undefined
        }
      >
        {/* Child nodes render here via React Flow absolute positioning */}
      </div>

      {/* Hidden handles to prevent "Couldn't create edge" warnings if edges connect to groups */}
      <Handle type="target" position={Position.Top} style={{ opacity: 0, pointerEvents: 'none' }} />
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ opacity: 0, pointerEvents: 'none' }}
      />
    </div>
  )
})

GroupNode.displayName = 'GroupNode'
