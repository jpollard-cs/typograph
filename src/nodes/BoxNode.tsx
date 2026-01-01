import { Handle, Position, NodeToolbar, useStore, useReactFlow } from '@xyflow/react'
import { memo, useState, useRef, useEffect, useCallback } from 'react'
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { useOverflow } from '../hooks/useOverflow'
import { MermaidDiagram } from '../ui/MermaidDiagram'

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
              className="mermaid-node-preview"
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
          <div className="node-toolbar-primary">
            <button
              className="toolbar-circle-btn add"
              onClick={handleAddConnection}
              title="Add connected node"
            >
              <span className="circle-icon">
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
              <span className="circle-label">Add</span>
            </button>
            <button
              className="toolbar-circle-btn link"
              onClick={() => data.onStartLinkMode && data.onStartLinkMode(id)}
              title="Start Link Mode"
            >
              <span className="circle-icon">
                <i className="fa-solid fa-link" />
              </span>
              <span className="circle-label">Link</span>
            </button>
            <button
              className="toolbar-circle-btn delete"
              onClick={handleDelete}
              title="Delete node"
            >
              <span className="circle-icon">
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
              <span className="circle-label">Delete</span>
            </button>
          </div>
        )}

        {/* Level 2: Node type selection */}
        {showNodeTypes && (
          <div className="toolbar-submenu-container">
            {/* Row of buttons: Back + Types */}
            <div className="toolbar-submenu-row">
              <button className="toolbar-circle-btn secondary" onClick={handleBack} title="Back">
                <span className="circle-icon">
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
                <span className="circle-label">Back</span>
              </button>
              {quickTypes.map((t) => (
                <button
                  key={t.type}
                  className="toolbar-circle-btn type-btn"
                  onClick={() => handleAddNode(t.type)}
                  title={t.label}
                >
                  <span className="circle-icon">
                    {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                  </span>
                  <span className="circle-label">{t.label}</span>
                </button>
              ))}
            </div>

            {/* Search input - always visible below buttons */}
            <div className="toolbar-search-pill">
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
                className="toolbar-search-inline"
                placeholder="Search types..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>

            {/* Search results */}
            {filter && (
              <div className="toolbar-search-results">
                {filteredTypes.map((t) => (
                  <button
                    key={t.type}
                    className="toolbar-result-btn"
                    onClick={() => handleAddNode(t.type)}
                  >
                    <span className="result-icon">
                      {t.icon?.startsWith('fa') ? <i className={t.icon} /> : t.icon || '📦'}
                    </span>
                    <span className="result-label">{t.label}</span>
                  </button>
                ))}
                {filteredTypes.length === 0 && <div className="toolbar-no-results">No matches</div>}
              </div>
            )}
          </div>
        )}
      </NodeToolbar>
      <div className="node-header">
        <span className="emoji">{badgeFor(data.kind, allTypes)}</span>
        <span className="label">{data.label}</span>
        {hasDescription && (
          <button className={`expand-btn ${expanded ? 'open' : ''}`} onClick={handleToggleExpand}>
            <i className="fa-solid fa-chevron-down" />
          </button>
        )}
      </div>

      {expanded && hasDescription && (
        <div className="node-body">
          <div className="desc-preview" ref={descRef}>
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
                    className="mermaid-node-preview"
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
              className="open-details-btn"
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

      <style>{`
        /* ========== NODE TOOLBAR STYLES ========== */
        
        /* Ensure React Flow toolbar stays above node content */
        .react-flow__node-toolbar {
            z-index: 1000 !important;
        }
        
        /* Primary toolbar - transparent background with circular buttons */
        .node-toolbar-primary {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 4px;
            background: transparent;
        }
        
        /* Circular buttons that expand on hover (desktop only) */
        .toolbar-circle-btn {
            width: 42px;
            height: 42px;
            border-radius: 50%;
            border: none;
            background: #18181b;
            color: white;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 0;
            padding: 0;
            cursor: pointer;
            font-size: 16px;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            overflow: hidden;
            white-space: nowrap;
            box-shadow: 
                0 4px 12px rgba(0,0,0,0.25),
                0 2px 4px rgba(0,0,0,0.15);
        }
        
        .toolbar-circle-btn .circle-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 42px;
            min-width: 42px;
            height: 42px;
            flex-shrink: 0;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        .toolbar-circle-btn .circle-label {
            max-width: 0;
            opacity: 0;
            overflow: hidden;
            font-size: 12px;
            font-weight: 500;
            padding-right: 0;
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        /* Desktop hover effect - expand to pill with label */
        @media (hover: hover) {
            .toolbar-circle-btn:hover {
                width: auto;
                border-radius: 21px;
                background: #27272a;
                transform: translateY(-3px);
                box-shadow: 
                    0 8px 20px rgba(0,0,0,0.3),
                    0 4px 8px rgba(0,0,0,0.2);
            }
            
            .toolbar-circle-btn:hover .circle-icon {
                width: 34px;
                min-width: 34px;
                padding-left: 4px;
            }
            
            .toolbar-circle-btn:hover .circle-label {
                max-width: 100px;
                opacity: 1;
                padding-right: 14px;
            }
        }
        
        .toolbar-circle-btn:active {
            transform: scale(0.95);
        }
        
        /* Add button - default dark */
        .toolbar-circle-btn.add {
            background: #18181b;
        }
        
        /* Link button - blue accent for link mode */
        .toolbar-circle-btn.link {
            background: #2563eb;
        }
        .toolbar-circle-btn.link:hover {
            background: #3b82f6;
        }
        
        /* Delete button - red tint */
        .toolbar-circle-btn.delete {
            background: #dc2626;
        }
        .toolbar-circle-btn.delete:hover {
            background: #ef4444;
        }
        
        /* Type buttons in submenu - start circular, expand on hover */
        .toolbar-circle-btn.type-btn {
            width: 38px;
            height: 38px;
        }
        .toolbar-circle-btn.type-btn .circle-icon {
            width: 38px;
            min-width: 38px;
            height: 38px;
        }
        
        /* Type button hover expansion - must override base size */
        @media (hover: hover) {
            .toolbar-circle-btn.type-btn:hover {
                width: auto;
                border-radius: 19px;
                background: #27272a;
                transform: translateY(-3px);
                box-shadow: 
                    0 8px 20px rgba(0,0,0,0.3),
                    0 4px 8px rgba(0,0,0,0.2);
            }
            
            .toolbar-circle-btn.type-btn:hover .circle-icon {
                width: 30px;
                min-width: 30px;
                padding-left: 6px;
            }
            
            .toolbar-circle-btn.type-btn:hover .circle-label {
                max-width: 100px;
                opacity: 1;
                padding-right: 12px;
            }
        }
        
        /* More button */
        .toolbar-circle-btn.more-btn {
            background: #3f3f46;
        }
        
        @media (hover: hover) {
            .toolbar-circle-btn.more-btn:hover {
                width: auto;
                border-radius: 19px;
                background: #52525b;
                transform: translateY(-3px);
                box-shadow: 
                    0 8px 20px rgba(0,0,0,0.3),
                    0 4px 8px rgba(0,0,0,0.2);
            }
            
            .toolbar-circle-btn.more-btn:hover .circle-icon {
                width: 30px;
                min-width: 30px;
                padding-left: 6px;
            }
            
            .toolbar-circle-btn.more-btn:hover .circle-label {
                max-width: 60px;
                opacity: 1;
                padding-right: 12px;
            }
        }
        
        /* ========== SUBMENU STYLES ========== */
        /* Simple vertical layout with search always visible */
        
        .toolbar-submenu-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 8px;
            padding: 4px;
            background: transparent;
            animation: submenuFadeIn 0.2s ease-out;
        }
        
        .toolbar-submenu-row {
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 8px;
        }
        
        /* Secondary button (back) - same style as primary but gray */
        .toolbar-circle-btn.secondary {
            background: #3f3f46;
        }
        
        @media (hover: hover) {
            .toolbar-circle-btn.secondary:hover {
                width: auto;
                border-radius: 19px;
                background: #52525b;
                transform: translateY(-3px);
                box-shadow: 
                    0 8px 20px rgba(0,0,0,0.3),
                    0 4px 8px rgba(0,0,0,0.2);
            }
            
            .toolbar-circle-btn.secondary:hover .circle-icon {
                width: 30px;
                min-width: 30px;
                padding-left: 6px;
            }
            
            .toolbar-circle-btn.secondary:hover .circle-label {
                max-width: 60px;
                opacity: 1;
                padding-right: 12px;
            }
        }
        
        @keyframes submenuFadeIn {
            from {
                opacity: 0;
                transform: translateY(4px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        
        /* Search always visible at bottom */
        .toolbar-search-always-visible {
            display: flex;
            flex-direction: column;
            gap: 8px;
            position: relative;
        }
        
        /* Search pill - inline search */
        .toolbar-search-pill {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            background: #18181b;
            color: white;
            border: none;
            border-radius: 21px;
            box-shadow: 
                0 4px 12px rgba(0,0,0,0.25),
                0 2px 4px rgba(0,0,0,0.15);
            transition: all 0.2s ease;
            min-width: 0;
        }
        
        .toolbar-search-pill svg {
            opacity: 0.5;
            flex-shrink: 0;
        }
        
        .toolbar-search-inline {
            background: transparent;
            border: none;
            color: white;
            font-size: 14px;
            font-weight: 500;
            outline: none;
            width: 100%;
            min-width: 0;
        }
        
        .toolbar-search-inline::placeholder {
            color: rgba(255,255,255,0.4);
        }
        
        /* Search results dropdown */
        .toolbar-search-results {
            position: absolute;
            top: 100%;
            left: 0;
            right: 0;
            margin-top: 8px;
            background: #18181b;
            border-radius: 14px;
            padding: 8px;
            box-shadow: 
                0 8px 24px rgba(0,0,0,0.3),
                0 4px 8px rgba(0,0,0,0.2);
            max-height: 200px;
            overflow-y: auto;
            z-index: 100;
            animation: resultsSlideIn 0.2s ease-out;
        }
        
        @keyframes resultsSlideIn {
            from {
                opacity: 0;
                transform: translateY(-8px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        
        .toolbar-result-btn {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px 12px;
            background: transparent;
            color: white;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 500;
            width: 100%;
            text-align: left;
            transition: background 0.15s ease;
        }
        
        .toolbar-result-btn:hover {
            background: rgba(255,255,255,0.1);
        }
        
        .result-icon {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 20px;
            font-size: 16px;
        }
        
        .result-label {
            flex: 1;
            opacity: 0.9;
        }
        
        .toolbar-no-results {
            padding: 12px;
            text-align: center;
            color: rgba(255,255,255,0.4);
            font-size: 13px;
        }
        
        /* ========== MOBILE STYLES ========== */
        @media (max-width: 768px) {
            /* Submenu container on mobile */
            .toolbar-submenu-container {
                max-width: calc(100vw - 64px);
            }
            
            .toolbar-submenu-row {
                flex-wrap: nowrap;
            }
            
            /* Keep circular buttons circular on mobile - no expansion */
            .toolbar-submenu-container .toolbar-circle-btn {
                width: 38px !important;
                height: 38px !important;
                border-radius: 50% !important;
                flex-shrink: 0;
            }
            
            .toolbar-submenu-container .toolbar-circle-btn .circle-icon {
                width: 38px !important;
                min-width: 38px !important;
                height: 38px !important;
                font-size: 18px; /* Font Awesome icons */
            }
            
            /* Hide labels on mobile - only show icons */
            .toolbar-submenu-container .toolbar-circle-btn .circle-label {
                display: none !important;
            }
            
            .toolbar-search-pill {
                padding: 8px 10px;
                min-width: 140px;
            }
            
            .toolbar-search-inline {
                width: 100%;
                font-size: 13px;
            }
            
            .toolbar-search-results {
                min-width: 180px;
            }
            
            /* Increase SVG icon sizes for better mobile touch experience */
            /* Primary toolbar buttons (Add, Delete) - SVG icons */
            .node-toolbar-primary .toolbar-circle-btn svg {
                width: 24px;
                height: 24px;
            }
            
            /* Primary toolbar buttons - Font Awesome icons (Link button) */
            .node-toolbar-primary .toolbar-circle-btn i.fa-solid,
            .node-toolbar-primary .toolbar-circle-btn i.fa-regular,
            .node-toolbar-primary .toolbar-circle-btn i[class*="fa-"] {
                font-size: 22px !important;
                line-height: 1;
            }
            
            /* Link button specific - ensure icon is centered and properly sized */
            .node-toolbar-primary .toolbar-circle-btn.link .circle-icon {
                font-size: 24px;
            }
            
            .node-toolbar-primary .toolbar-circle-btn.link .circle-icon i {
                font-size: 24px !important;
                width: auto;
                height: auto;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            
            /* Submenu buttons (Back, Type buttons) - SVG */
            .toolbar-submenu-container .toolbar-circle-btn svg {
                width: 20px;
                height: 20px;
            }
            
            /* Submenu buttons - Font Awesome icons */
            .toolbar-submenu-container .toolbar-circle-btn i.fa-solid,
            .toolbar-submenu-container .toolbar-circle-btn i.fa-regular,
            .toolbar-submenu-container .toolbar-circle-btn i[class*="fa-"] {
                font-size: 18px !important;
            }
            
            /* Search icon */
            .toolbar-search-pill svg {
                width: 16px;
                height: 16px;
            }
        }
        
        /* ========== OTHER NODE STYLES ========== */
        .expand-btn {
          background: none;
          border: none;
          cursor: pointer;
          color: inherit;
          opacity: 0.5;
          padding: 4px;
          margin-left: auto;
          transition: transform 0.2s;
        }
        .expand-btn:hover { opacity: 1; }
        .expand-btn.open { transform: rotate(180deg); }
        
        .node-body {
          padding: 10px 14px;
          border-top: 1px solid rgba(0,0,0,0.05);
          font-size: 12px;
          line-height: 1.5;
          color: inherit;
          opacity: 0.95;
        }
        
        .desc-preview {
          max-height: 140px;
          overflow: hidden;
          text-overflow: ellipsis;
          display: -webkit-box;
          -webkit-line-clamp: 6;
          -webkit-box-orient: vertical;
          margin-bottom: 8px;
          white-space: pre-wrap;
        }
        
        /* When mermaid is present, allow more space */
        .desc-preview:has(.mermaid-node-preview) {
          max-height: 200px;
          -webkit-line-clamp: unset;
        }
        
        .desc-preview p {
          margin: 0 0 8px 0;
        }
        .desc-preview p:last-child {
          margin-bottom: 0;
        }
        
        .desc-preview code {
          background: rgba(0,0,0,0.06);
          padding: 1px 4px;
          border-radius: 3px;
          font-size: 11px;
        }
        
        .desc-preview pre {
          background: rgba(0,0,0,0.04);
          padding: 8px;
          border-radius: 6px;
          overflow-x: auto;
          font-size: 11px;
          margin: 8px 0;
        }
        
        .open-details-btn {
          width: 100%;
          padding: 10px 14px;
          background: linear-gradient(135deg, #18181b 0%, #27272a 100%);
          border: none;
          border-radius: 10px;
          color: white;
          cursor: pointer;
          font-size: 12px;
          font-weight: 500;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: all 0.2s ease;
          box-shadow: 
            0 2px 8px rgba(0,0,0,0.15),
            inset 0 1px 0 rgba(255,255,255,0.1);
        }
        .open-details-btn:hover {
          background: linear-gradient(135deg, #27272a 0%, #3f3f46 100%);
          transform: translateY(-1px);
          box-shadow: 
            0 4px 12px rgba(0,0,0,0.2),
            inset 0 1px 0 rgba(255,255,255,0.15);
        }
        .open-details-btn:active {
          transform: scale(0.98);
        }
        .open-details-btn svg {
          opacity: 0.9;
        }
        .mermaid-loading {
          padding: 8px;
          color: var(--node-muted, #5f6368);
          font-style: italic;
          font-size: 11px;
        }
        .mermaid-node-preview {
          display: flex;
          justify-content: center;
          align-items: center;
          background: var(--bg, #fafafa);
          padding: 12px;
          border-radius: 8px;
          min-height: 60px;
          margin: 8px 0;
        }
        .mermaid-node-preview svg {
          max-width: 100%;
          height: auto;
        }
      `}</style>
    </div>
  )
})
