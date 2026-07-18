import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  MarkerType,
  useStore,
  type EdgeProps,
  type Node,
} from '@xyflow/react'
// Helper to generate marker ID matching React Flow's internal format
// Format: {rfId}__color={color}&type={markerType}
// Prefixed with _ as currently unused but kept for future use
function _getMarkerUrl(marker: { type: MarkerType; color?: string }, rfId?: string): string {
  const prefix = rfId ? `${rfId}__` : ''
  const color = marker.color || '#000'
  return `url('#${prefix}color=${color}&type=${marker.type}')`
}
import { useState, useCallback, useRef, useEffect, useMemo, memo } from 'react'

import styles from './styles/edge.module.css'

// Minimum distance from edge label to node (in pixels) before applying offset
const MIN_NODE_DISTANCE = 60
// Offset applied when label is too close to a node
const LABEL_OFFSET = 30
// Toolbar positioning threshold - if label is above this Y, show toolbar below
const TOOLBAR_POSITION_THRESHOLD = 0.5
const EMPTY_NODES: Node[] = []
const DEFAULT_TRANSFORM: [number, number, number] = [0, 0, 1]

interface SmartEdgeData {
  onDelete?: (id: string) => void
  onLabelChange?: (id: string, label: string) => void
  onStyleChange?: (id: string, style: Record<string, unknown>) => void
  pathType?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
  arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
  readOnly?: boolean
}

export const SmartEdge = memo(function SmartEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  markerStart,
  label,
  selected,
  data,
  source,
  target,
}: EdgeProps & { markerStart?: EdgeProps['markerEnd'] }) {
  const edgeData = data as SmartEdgeData | undefined

  // Determine path function based on pathType
  const pathType = edgeData?.pathType || 'default'
  let getPath = getBezierPath
  switch (pathType) {
    case 'straight':
      getPath = getStraightPath
      break
    case 'step':
    case 'smoothstep':
      getPath = getSmoothStepPath
      break
    case 'bezier':
    default:
      getPath = getBezierPath
      break
  }

  const [edgePath, labelX, labelY] = getPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  })

  // Get all nodes from ReactFlow store for collision detection
  // OPTIMIZATION: For large graphs (>50 nodes), skip fetching nodes to prevent O(N) re-renders
  // and O(E*N) collision calculations.
  const nodes =
    useStore((store) => {
      if (store.nodes.length > 50) return EMPTY_NODES
      return store.nodes
    }) ?? EMPTY_NODES
  const transform = useStore((store) => store.transform) ?? DEFAULT_TRANSFORM

  // Calculate label offset to avoid node collisions
  const labelOffset = useMemo(() => {
    // Early return if nodes is not available or empty
    if (!nodes || !Array.isArray(nodes) || nodes.length === 0) {
      return { x: 0, y: 0 }
    }

    // Ensure transform is valid [x, y, zoom]
    if (!Array.isArray(transform) || transform.length < 3) {
      return { x: 0, y: 0 }
    }

    const [tx, ty, zoom] = transform

    // Convert label position to screen coordinates
    const screenX = labelX * zoom + tx
    const screenY = labelY * zoom + ty

    let offsetX = 0
    let offsetY = 0

    // Check distance to all nodes
    for (const node of nodes) {
      // Skip if node is invalid
      if (!node || !node.position) continue

      // Skip source and target nodes (they're expected to be close)
      if (node.id === source || node.id === target) continue

      const nodeScreenX = node.position.x * zoom + tx
      const nodeScreenY = node.position.y * zoom + ty

      // Scale node bounds to screen coordinates
      const nodeWidth = (node.width || 200) * zoom
      const nodeHeight = (node.height || 100) * zoom
      const nodePadding = 20 // Extra padding for toolbar space

      const distanceX = Math.abs(screenX - nodeScreenX)
      const distanceY = Math.abs(screenY - nodeScreenY)

      // Check if label is too close to node
      if (
        distanceX < nodeWidth / 2 + MIN_NODE_DISTANCE &&
        distanceY < nodeHeight / 2 + MIN_NODE_DISTANCE + nodePadding
      ) {
        // Calculate offset direction (away from node center)
        const dx = screenX - nodeScreenX
        const dy = screenY - nodeScreenY
        const distance = Math.sqrt(dx * dx + dy * dy)

        if (distance > 0) {
          // Normalize and apply offset
          const offsetAmount = LABEL_OFFSET / zoom // Scale by zoom
          offsetX += (dx / distance) * offsetAmount
          offsetY += (dy / distance) * offsetAmount
        }
      }
    }

    return { x: offsetX, y: offsetY }
  }, [labelX, labelY, nodes, transform, source, target])

  const [zoom] = transform.length >= 3 ? [transform[2]] : [1]
  const shouldShowLabel = zoom > 0.4 // Hide labels when zoomed out

  // Determine toolbar position (above or below label)
  const toolbarPosition = useMemo(() => {
    // If label is in upper half of visible area, show toolbar below
    // Otherwise show above
    const yDiff = targetY - sourceY
    if (Math.abs(yDiff) < 1) {
      // Horizontal or very short edge - default to below
      return 'below'
    }
    const normalizedY = labelY / yDiff
    return normalizedY < TOOLBAR_POSITION_THRESHOLD ? 'below' : 'above'
  }, [labelY, sourceY, targetY])

  const [isHovered, setIsHovered] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editValue, setEditValue] = useState((label as string) || '')
  const inputRef = useRef<HTMLInputElement>(null)

  // Sync edit value when label changes externally
  useEffect(() => {
    if (!isEditing) {
      setEditValue((label as string) || '')
    }
  }, [label, isEditing])

  // Focus input when editing starts
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [isEditing])

  const handleLabelSubmit = useCallback(() => {
    if (editValue !== label) {
      edgeData?.onLabelChange?.(id, editValue)
    }
    setIsEditing(false)
  }, [editValue, label, edgeData, id])

  const handleDelete = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      edgeData?.onDelete?.(id)
    },
    [edgeData, id]
  )

  const handleStartEdit = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      if (!edgeData?.readOnly) setIsEditing(true)
    },
    [edgeData?.readOnly]
  )

  const showToolbar = !edgeData?.readOnly && (isHovered || selected) && !isEditing

  // Determine arrow markers based on arrowDirection style (used by parent component)
  const _arrowDirection = edgeData?.arrowDirection || 'to-target'

  // Resolve CSS variable to actual color for marker ID (computed for consistency, may be used in future)
  const _edgeColor = useMemo(() => {
    const strokeColor = (style.stroke as string) || 'var(--accent)'

    // If it's a CSS variable, resolve it
    if (strokeColor.startsWith('var(')) {
      const varName = strokeColor.match(/var\(([^)]+)\)/)?.[1]
      if (varName) {
        const computedColor = getComputedStyle(document.documentElement)
          .getPropertyValue(varName)
          .trim()
        return computedColor || '#3b82f6' // Fallback blue
      }
    }
    return strokeColor
  }, [style.stroke])

  // Get the React Flow instance ID for marker URL generation (kept for future use)
  const _rfId = useStore((store) => store.rfId)

  const markerConfig = useMemo(() => {
    // Use markers passed from parent (App.tsx) which handles the logic
    return {
      markerEnd,
      markerStart,
    }
  }, [markerEnd, markerStart])

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerConfig.markerEnd}
        markerStart={markerConfig.markerStart}
        style={style}
      />
      {shouldShowLabel && (
        <EdgeLabelRenderer>
          <div
            className={`${styles['edge-label-container']} ${toolbarPosition === 'above' ? styles['toolbar-above'] : ''}`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX + labelOffset.x}px, ${labelY + labelOffset.y}px)`,
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {/* Label display or edit input */}
            {isEditing ? (
              <input
                ref={inputRef}
                className={styles['edge-label-input']}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleLabelSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleLabelSubmit()
                  }
                  if (e.key === 'Escape') {
                    setEditValue((label as string) || '')
                    setIsEditing(false)
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              />
            ) : (
              <div
                className={`${styles['edge-label']} ${selected ? styles.selected : ''} ${!label ? styles['edge-label-empty'] : ''}`}
                onDoubleClick={edgeData?.readOnly ? undefined : handleStartEdit}
                title={edgeData?.readOnly ? undefined : 'Double-click to edit label'}
              >
                {label || 'Edge'}
              </div>
            )}

            {/* Toolbar - shows on hover or selection, positioned above or below */}
            {showToolbar && (
              <div className={styles['edge-toolbar']}>
                {/* Edit button */}
                <button
                  className={`${styles['toolbar-btn']} ${styles.edit}`}
                  onClick={handleStartEdit}
                  title="Edit label"
                >
                  <span className={styles['btn-icon']}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                      <path d="m15 5 4 4" />
                    </svg>
                  </span>
                  <span className={styles['btn-label']}>Edit</span>
                </button>

                {/* Delete button */}
                <button
                  className={`${styles['toolbar-btn']} ${styles.delete}`}
                  onClick={handleDelete}
                  title="Delete edge"
                >
                  <span className={styles['btn-icon']}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                    </svg>
                  </span>
                  <span className={styles['btn-label']}>Delete</span>
                </button>
              </div>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
})
