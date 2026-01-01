import { Handle, Position, NodeToolbar, useStore, useReactFlow } from '@xyflow/react'
import { memo, useState, useRef, useEffect, useCallback } from 'react'
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { useOverflow } from '../hooks/useOverflow'
import { MermaidDiagram } from '../ui/MermaidDiagram'
import nodeStyles from './BoxNode/styles/node.module.css'
import toolbarStyles from './BoxNode/styles/toolbar.module.css'

import type { TMermaidTheme } from '../core/graphSchema'

type Props = {
  data: {
    label: string
    kind: string
    description?: string
    bgColor?: string
    textColor?: string
    addNeighbor?: (kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => void
    onDeleteNode?: (nodeId: string) => void
    onLongPress?: (nodeId: string) => void
    onLinkModeTap?: (nodeId: string) => void
    onStartLinkMode?: (nodeId: string) => void
    linkMode?: boolean
    isLinkModeFirstNode?: boolean
    id?: string
    availableTypes?: Array<{ type: string; label: string; icon?: string }>
    onOpenDetails?: (id: string) => void
    mermaidTheme?: TMermaidTheme
    mermaidThemeVariables?: Record<string, string>
    expanded?: boolean
    onToggleExpand?: (id: string, expanded: boolean) => void
  }
  selected?: boolean
  id: string
}

// Selector to get selection count from ReactFlow store - this prevents unnecessary re-renders
const selectionCountSelector = (state: any) =>
  state.nodes.filter((n: any) => n.selected).length +
  state.edges.filter((e: any) => e.selected).length

const badgeFor = (kind: string, types: any[]) => {
  const t = types?.find((x) => x.type === kind)
  if (t?.icon) {
    if (t.icon.startsWith('fa')) return <i className={t.icon} />
    return t.icon
  }

  switch (kind) {
    case 'agent':
      return '🤖'
    case 'service':
      return '🧩'
    case 'tool':
      return '🛠️'
    case 'repo':
      return '📦'
    case 'queue':
      return '📬'
    case 'storage':
      return '💾'
    case 'domain':
      return '🏷️'
    case 'eventbus':
      return '⚡'
    default:
      return '⬚'
  }
}

export const BoxNode = memo(({ data, selected, id }: Props) => {
  // Use ReactFlow's store to get selection count without causing re-renders of all nodes
  const selectionCount = useStore(selectionCountSelector)
  const { setNodes } = useReactFlow()

  const bg = data.bgColor
  // Only apply custom text color if user has explicitly set one
  // Otherwise, let CSS handle it with --node-ink for proper contrast
  const hasCustomTextColor = !!data.textColor
  const style: React.CSSProperties = {
    background: bg,
    // If user set a custom color, apply it to the whole node
    ...(hasCustomTextColor ? { color: data.textColor } : {}),
  }
  const [showNodeTypes, setShowNodeTypes] = useState(false)
  const [filter, setFilter] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Select this node programmatically - Moved up for hoisting
  const selectThisNode = useCallback(() => {
    setNodes((nodes) =>
      nodes.map((n) => ({
        ...n,
        selected: n.id === id,
      }))
    )
  }, [id, setNodes])

  // Use prop state if available, fall back to local
  const [localExpanded, setLocalExpanded] = useState(false)
  const expanded = data.expanded !== undefined ? data.expanded : localExpanded

  const handleToggleExpand = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      const newState = !expanded
      if (data.onToggleExpand) {
        data.onToggleExpand(id, newState)
      } else {
        setLocalExpanded(newState)
      }

      // Also select this node to ensure toolbar shows for the right node
      if (!selected) {
        selectThisNode()
      }
    },
    [expanded, data.onToggleExpand, id, selected, selectThisNode]
  )

  const hasDescription = !!data.description

  const descRef = useRef<HTMLDivElement>(null)
  const isOverflowing = useOverflow(descRef as React.RefObject<HTMLElement>, expanded)

  // Long-press detection for mobile link mode activation
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isLongPressing, setIsLongPressing] = useState(false)
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null)

  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      // Don't trigger long-press if clicking on buttons or interactive elements
      const target = e.target as HTMLElement
      if (
        target.tagName === 'BUTTON' ||
        target.tagName === 'INPUT' ||
        target.closest('button, input')
      ) {
        return
      }

      // Record touch start position and time for tap detection
      const touch = e.touches[0]
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
      }

      setIsLongPressing(false)
      longPressTimerRef.current = setTimeout(() => {
        setIsLongPressing(true)
        if (data.onLongPress) {
          data.onLongPress(id)
          // Add haptic feedback if available
          if (navigator.vibrate) {
            navigator.vibrate(50)
          }
        }
      }, 500) // 500ms for long-press
    },
    [data, id]
  )

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      // Track if timer was active to ensure tap detection only happens for valid touches
      // (not on buttons/inputs where handleTouchStart early-returns)
      const hadTimer = !!longPressTimerRef.current

      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = null
      }

      // Detect tap for link mode
      if (data.linkMode && data.onLinkModeTap && touchStartRef.current && hadTimer) {
        const touch = e.changedTouches[0]
        const deltaX = Math.abs(touch.clientX - touchStartRef.current.x)
        const deltaY = Math.abs(touch.clientY - touchStartRef.current.y)
        const deltaTime = Date.now() - touchStartRef.current.time

        // Consider it a tap if: short duration (< 500ms), minimal movement (< 10px)
        if (deltaTime < 500 && deltaX < 10 && deltaY < 10) {
          // Trigger link mode tap
          data.onLinkModeTap(id)
        }
      }

      touchStartRef.current = null
      setIsLongPressing(false)
    },
    [data, id]
  )

  const handleTouchMove = useCallback(() => {
    // Cancel long-press if user starts dragging
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    setIsLongPressing(false)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
      }
    }
  }, [])

  // Close toolbar submenu when selection changes
  useEffect(() => {
    if (!selected) {
      setShowNodeTypes(false)
      setFilter('')
      setSearchFocused(false)
    }
  }, [selected])

  const allTypes = data.availableTypes || []
  const quickTypes = allTypes.slice(0, 4)
  const filteredTypes = filter
    ? allTypes.filter((t) => t.label.toLowerCase().includes(filter.toLowerCase()))
    : allTypes

  const handleAddConnection = () => {
    setShowNodeTypes(true)
  }

  const handleBack = () => {
    if (searchFocused || filter) {
      setSearchFocused(false)
      setFilter('')
    } else {
      setShowNodeTypes(false)
    }
  }

  const handleAddNode = (type: string) => {
    data.addNeighbor && data.addNeighbor(type, id, 'right')
    setShowNodeTypes(false)
    setFilter('')
  }

  const handleDelete = () => {
    data.onDeleteNode && data.onDeleteNode(id)
  }

  const markdownComponents = React.useMemo(
    () => ({
      code({ node, inline, className, children, ...props }: any) {
        const match = /language-(\w+)/.exec(className || '')
        const isMermaid = match && match[1] === 'mermaid'

        if (!inline && isMermaid && (selected || expanded)) {
          return (
            <MermaidDiagram
              code={String(children).replace(/\n$/, '')}
              className={nodeStyles['mermaid-node-preview']}
              onClick={(e) => e.stopPropagation()}
              theme={data.mermaidTheme}
              themeVariables={data.mermaidThemeVariables}
            />
          )
        }

        return (
          <code className={className} {...props}>
            {children}
          </code>
        )
      },
    }),
    [selected, expanded, data.mermaidTheme, data.mermaidThemeVariables]
  )

  return (
    <div
      className={`node-box kind-${data.kind} ${expanded ? 'expanded' : ''} ${isLongPressing ? 'long-pressing' : ''} ${data.isLinkModeFirstNode ? 'link-mode-first-node' : ''}`}
      style={style}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
    >
      <NodeToolbar
        isVisible={!!selected && selectionCount === 1}
        position={Position.Top}
        offset={8}
      >
        {/* Level 1: Primary action buttons - Add, Link, and Delete */}
        {!showNodeTypes && (
          <div className={toolbarStyles['node-toolbar-primary']}>
            <button
              className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles.add}`}
              onClick={handleAddConnection}
              title="Add connected node"
            >
              <span className={toolbarStyles['circle-icon']}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className={toolbarStyles['circle-label']}>Add</span>
            </button>
            <button
              className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles.link}`}
              onClick={() => data.onStartLinkMode && data.onStartLinkMode(id)}
              title="Start Link Mode"
            >
              <span className={toolbarStyles['circle-icon']}>
                <i className="fa-solid fa-link" />
              </span>
              <span className={toolbarStyles['circle-label']}>Link</span>
            </button>
            <button
              className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles.delete}`}
              onClick={handleDelete}
              title="Delete node"
            >
              <span className={toolbarStyles['circle-icon']}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </span>
              <span className={toolbarStyles['circle-label']}>Delete</span>
            </button>
          </div>
        )}

        {/* Level 2: Node type selection */}
        {showNodeTypes && (
          <div className={toolbarStyles['toolbar-submenu-container']}>
            {/* Row of buttons: Back + Types */}
            <div className={toolbarStyles['toolbar-submenu-row']}>
              <button
                className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles.secondary}`}
                onClick={handleBack}
                title="Back"
              >
                <span className={toolbarStyles['circle-icon']}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </span>
                <span className={toolbarStyles['circle-label']}>Back</span>
              </button>
              {quickTypes.map((t) => (
                <button
                  key={t.type}
                  className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles['type-btn']}`}
                  onClick={() => handleAddNode(t.type)}
                  title={t.label}
                >
                  <span className={toolbarStyles['circle-icon']}>
                    {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                  </span>
                  <span className={toolbarStyles['circle-label']}>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Search input - always visible below buttons */}
            <div className={toolbarStyles['toolbar-search-pill']}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={inputRef}
                className={toolbarStyles['toolbar-search-inline']}
                placeholder="Search types..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>

            {/* Search results */}
            {filter && (
              <div className={toolbarStyles['toolbar-search-results']}>
                {filteredTypes.map((t) => (
                  <button
                    key={t.type}
                    className={toolbarStyles['toolbar-result-btn']}
                    onClick={() => handleAddNode(t.type)}
                  >
                    <span className={toolbarStyles['result-icon']}>
                      {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                    </span>
                    <span className={toolbarStyles['result-label']}>{t.label}</span>
                  </button>
                ))}
                {filteredTypes.length === 0 && (
                  <div className={toolbarStyles['toolbar-no-results']}>No matches</div>
                )}
              </div>
            )}
          </div>
        )}
      </NodeToolbar>
      <div className="node-header">
        <span className="emoji">{badgeFor(data.kind, allTypes)}</span>
        <span className="label">{data.label}</span>
        {hasDescription && (
          <button
            className={`${nodeStyles['expand-btn']} ${expanded ? nodeStyles.open : ''}`}
            onClick={handleToggleExpand}
          >
            <i className="fa-solid fa-chevron-down" />
          </button>
        )}
      </div>

      {expanded && hasDescription && (
        <div className={nodeStyles['node-body']}>
          <div className={nodeStyles['desc-preview']} ref={descRef}>
            {(() => {
              // Auto-detect if the entire description is likely a mermaid diagram (even without backticks)
              const trimmed = data.description?.trim() || ''
              // Only auto-detect as raw mermaid if it DOES NOT contain any code blocks
              // If it has backticks, let ReactMarkdown handle it
              const hasBackticks = trimmed.includes('```')
              const isMermaidLike =
                !hasBackticks &&
                (trimmed.match(
                  /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|mermaid)/
                ) ||
                  trimmed.includes('-->') ||
                  trimmed.includes('---'))

              if ((selected || expanded) && isMermaidLike) {
                return (
                  <MermaidDiagram
                    code={trimmed}
                    className={nodeStyles['mermaid-node-preview']}
                    onClick={(e) => e.stopPropagation()}
                    theme={data.mermaidTheme}
                    themeVariables={data.mermaidThemeVariables}
                  />
                )
              }

              return (
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                  {data.description}
                </ReactMarkdown>
              )
            })()}
          </div>
          {isOverflowing && (
            <button
              className={nodeStyles['open-details-btn']}
              onClick={(e) => {
                e.stopPropagation()
                data.onOpenDetails && data.onOpenDetails(id)
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
              <span>View Full</span>
            </button>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} />
      <Handle type="target" position={Position.Left} />
    </div>
  )
})
