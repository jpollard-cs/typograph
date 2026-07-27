import { Handle, Position, NodeToolbar, useReactFlow, useUpdateNodeInternals } from '@xyflow/react'
import { memo, useState, useRef, useCallback, useEffect } from 'react'
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { useLongPress } from '../hooks/useLongPress'
import { useOverflow } from '../hooks/useOverflow'
import { useToolbarState } from '../hooks/useToolbarState'
import { documentRegistry } from '../modules/diagram/application/services/DocumentRegistryService'
import { useNodeScanState } from '../ui/hooks/useNodeScanState'
import { MarkdownPreviewLimitNotice } from '../ui/markdown/MarkdownPreviewLimitNotice'
import { assessMarkdownPreview } from '../ui/markdown/previewPolicy'
import { MermaidDiagram } from '../ui/MermaidDiagram'
import { useGraphSelectionCount } from '../ui/shell/GraphCanvasContext'
import {
  createMarkdownEnhancementComponents,
  preprocessMarkdownExtensions,
} from '../ui/utils/markdownEnhancements'
import nodeStyles from './BoxNode/styles/node.module.css'
import toolbarStyles from './BoxNode/styles/toolbar.module.css'

import type { TMermaidTheme } from '../core/graphSchema'

/**
 * Node type definition for badgeFor function
 */
interface NodeTypeDef {
  type: string
  label: string
  icon?: string
  remoteIcon?: string
}

type Props = {
  data: {
    label: string
    kind: string
    description?: string
    bgColor?: string
    textColor?: string
    borderColor?: string
    renderBgColor?: string
    renderTextColor?: string
    renderMutedColor?: string
    renderBorderColor?: string
    addNeighbor?: (kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => void
    onDeleteNode?: (nodeId: string) => void
    onAddReferencedNeighbor?: (nodeId: string) => void
    onLongPress?: (nodeId: string) => void
    onLinkModeTap?: (nodeId: string) => void
    onStartLinkMode?: (nodeId: string) => void
    linkMode?: boolean
    isLinkModeFirstNode?: boolean
    id?: string
    availableTypes?: Array<{ type: string; label: string; icon?: string; remoteIcon?: string }>
    quickActionTypeIds?: string[]
    onOpenDetails?: (id: string) => void
    mermaidTheme?: TMermaidTheme
    mermaidThemeVariables?: Record<string, string>
    mermaidDarkMode?: boolean
    expanded?: boolean
    onToggleExpand?: (id: string, expanded: boolean) => void
    isGroupSelected?: boolean
    // Lineage badge - shows when this node is the lineage target
    lineageBadge?: {
      direction: 'upstream' | 'downstream'
      onExit?: () => void
    } | null
    graphId?: string
    remoteIndicatorIcon?: string
    readOnly?: boolean
  }
  selected?: boolean
  id: string
}

const badgeFor = (kind: string, types: NodeTypeDef[]) => {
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

const iconGlyph = (icon: string | undefined, fallback: string) => {
  if (!icon) return fallback
  if (icon.startsWith('fa')) return <i className={icon} />
  return icon
}

export const BoxNode = memo(({ data, selected, id }: Props) => {
  const selectionCount = useGraphSelectionCount() ?? (selected ? 1 : 0)
  const { setNodes } = useReactFlow()
  const updateNodeInternals = useUpdateNodeInternals()

  // Tron scanline interaction
  const scanState = useNodeScanState(id)

  // `render*` colors are contrast-safe runtime values from useGraphSync.
  // Fall back to raw per-node overrides for compatibility.
  const resolvedBgColor =
    data.renderBgColor ||
    (data.bgColor && data.bgColor !== 'THEME_DEFAULT' ? data.bgColor : undefined)
  const resolvedTextColor =
    data.renderTextColor ||
    (data.textColor && data.textColor !== 'THEME_DEFAULT' ? data.textColor : undefined)
  const resolvedBorderColor = data.renderBorderColor || data.borderColor

  const style: React.CSSProperties = {
    ...(resolvedBgColor ? { background: resolvedBgColor } : {}),
    ...(resolvedTextColor
      ? {
          color: resolvedTextColor,
          ['--node-ink' as string]: resolvedTextColor,
        }
      : {}),
    ...(data.renderMutedColor ? { ['--node-muted' as string]: data.renderMutedColor } : {}),
    ...(resolvedBorderColor ? { borderColor: resolvedBorderColor } : {}),
    // Apply scan progress as CSS variable for glass sweep effect
    ...(scanState.isScanning
      ? { ['--scan-progress' as string]: scanState.progress.toFixed(3) }
      : {}),
  }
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

  // Force update handles when expanded state changes to ensure edges stay connected properly

  // Force update handles when expanded state changes to ensure edges stay connected properly
  useEffect(() => {
    updateNodeInternals(id)
  }, [expanded, id, updateNodeInternals])

  // Sync title if this is a graph ref
  // We use this local state to override data.label for display if it differs
  const [syncedTitle, setSyncedTitle] = useState<string | null>(null)

  useEffect(() => {
    if (!data.graphId || data.readOnly) return

    // Import lazily to avoid circular dependencies if possible, or assume it's available in scope
    // But since we can't dynamic import easily inside component without async,
    // we should rely on the service being singleton.
    // For now, let's assume `documentRegistry` is available via module import at top.

    // Initial fetch
    const docInfo = documentRegistry.get(data.graphId)
    if (docInfo) setSyncedTitle(docInfo.title)

    // Subscribe
    const unsubscribe = documentRegistry.subscribe(() => {
      const updated = documentRegistry.get(data.graphId!)
      if (updated) setSyncedTitle(updated.title)
    })
    return unsubscribe
  }, [data.graphId, data.readOnly])

  // Use synced title if available, otherwise fallback to data.label
  const displayLabel = syncedTitle || data.label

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
    [expanded, id, selected, selectThisNode, data]
  )

  const hasDescription = !!data.description

  const descRef = useRef<HTMLDivElement>(null)
  const isOverflowing = useOverflow(descRef as React.RefObject<HTMLElement>, expanded)

  // Use custom hooks for long-press and toolbar state
  const { isLongPressing, handleTouchStart, handleTouchEnd, handleTouchMove } = useLongPress({
    id,
    onLongPress: data.onLongPress,
    onTap: data.onLinkModeTap,
    linkMode: data.linkMode,
    delay: 500,
  })

  const allTypes = data.availableTypes || []
  const {
    showNodeTypes,
    filter,
    quickTypes,
    filteredTypes,
    handleAddConnection,
    handleBack,
    handleNodeTypeClick,
    setFilter,
    setShowNodeTypes,
  } = useToolbarState({
    nodeTypes: allTypes,
    quickActionTypeIds: data.quickActionTypeIds || undefined,
    onAddNode: (type: string) => data.addNeighbor && data.addNeighbor(type, id, 'right'),
    selected,
  })

  const handleDelete = () => {
    if (data.onDeleteNode) {
      data.onDeleteNode(id)
    }
  }

  const handleAddReferencedNode = () => {
    if (!data.onAddReferencedNeighbor) return
    data.onAddReferencedNeighbor(id)
    setShowNodeTypes(false)
    setFilter('')
  }

  const description = data.description || ''
  const previewAssessment = React.useMemo(
    () => assessMarkdownPreview(expanded ? description : ''),
    [description, expanded]
  )
  const markdownComponents = React.useMemo(() => {
    if (!expanded || !previewAssessment.supported) return null
    return {
      ...createMarkdownEnhancementComponents(),
      code({
        inline,
        className,
        children,
        ...props
      }: React.ComponentProps<'code'> & { inline?: boolean }) {
        const match = /language-(\w+)/.exec(className || '')
        const isMermaid = match && match[1] === 'mermaid'

        // Convert children to string safely for mermaid processing
        // ReactMarkdown passes code content as string children, but TypeScript types it as ReactNode
        const childrenText =
          typeof children === 'string'
            ? children
            : Array.isArray(children)
              ? children.filter((c): c is string => typeof c === 'string').join('')
              : ''

        if (!inline && isMermaid && (selected || expanded)) {
          return (
            <MermaidDiagram
              code={childrenText.replace(/\n$/, '')}
              className={nodeStyles['mermaid-node-preview']}
              onClick={(e) => e.stopPropagation()}
              theme={data.mermaidTheme}
              themeVariables={data.mermaidThemeVariables}
              darkMode={data.mermaidDarkMode}
            />
          )
        }

        return (
          <code className={className} {...props}>
            {children}
          </code>
        )
      },
    }
  }, [
    selected,
    expanded,
    data.mermaidTheme,
    data.mermaidThemeVariables,
    data.mermaidDarkMode,
    previewAssessment,
  ])
  const renderedDescription = React.useMemo(
    () =>
      expanded && previewAssessment.supported ? preprocessMarkdownExtensions(description) : '',
    [description, expanded, previewAssessment]
  )

  return (
    <div
      className={`node-box kind-${data.kind} ${data.graphId ? 'node-remote' : ''} ${expanded ? 'expanded' : ''} ${isLongPressing ? 'long-pressing' : ''} ${data.isLinkModeFirstNode ? 'link-mode-first-node' : ''} ${selected || data.isGroupSelected ? nodeStyles['group-selected'] : ''} ${scanState.isScanning ? 'scanning' : ''} ${scanState.wasScanned ? 'scan-detected' : ''}`}
      style={style}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
      onDoubleClick={(e) => {
        if (data.graphId && !data.readOnly) {
          e.stopPropagation()
          const url = new URL(window.location.href)
          url.searchParams.set('doc', data.graphId)
          window.location.href = url.toString()
        }
      }}
    >
      {!data.readOnly && (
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
                aria-label="Add connected node"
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
                aria-label="Start Link Mode"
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
                aria-label="Delete node"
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
                {data.onAddReferencedNeighbor && (
                  <button
                    className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles['type-btn']} ${toolbarStyles.graphRef}`}
                    onClick={handleAddReferencedNode}
                    title="Referenced Graph"
                    aria-label="Add linked graph reference"
                  >
                    <span className={toolbarStyles['circle-icon']}>
                      <i className="fa-solid fa-diagram-project" />
                    </span>
                    <span className={toolbarStyles['circle-label']}>Reference</span>
                  </button>
                )}
                {quickTypes.map((t) => (
                  <button
                    key={t.type}
                    className={`${toolbarStyles['toolbar-circle-btn']} ${toolbarStyles['type-btn']}`}
                    onClick={() => handleNodeTypeClick(t.type)}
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
                      onClick={() => handleNodeTypeClick(t.type)}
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
      )}
      <div className="node-header">
        <span className="emoji">{badgeFor(data.kind, allTypes)}</span>
        <span className="label">{displayLabel}</span>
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
            {!previewAssessment.supported ? (
              <MarkdownPreviewLimitNotice assessment={previewAssessment} />
            ) : (
              (() => {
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
                      darkMode={data.mermaidDarkMode}
                    />
                  )
                }

                return (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={markdownComponents ?? undefined}
                  >
                    {renderedDescription}
                  </ReactMarkdown>
                )
              })()
            )}
          </div>
          {isOverflowing && (
            <button
              className={nodeStyles['open-details-btn']}
              onClick={(e) => {
                e.stopPropagation()
                if (data.onOpenDetails) {
                  data.onOpenDetails(id)
                }
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 3h6v6M14 10L21 3M21 3l-6 6" />
                <path d="M9 21H3v-6M10 14l-7 7M3 21l6-6" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* Handles */}
      {/* Default Handles (No ID) - kept first for backward compatibility */}
      <Handle type="source" position={Position.Right} />
      <Handle type="target" position={Position.Left} />

      {/* Extended Handles (With IDs) for 4-sided connectivity */}
      {/* TOP */}
      <Handle type="source" position={Position.Top} id="source-top" style={{ left: '60%' }} />
      <Handle type="target" position={Position.Top} id="target-top" style={{ left: '40%' }} />

      {/* RIGHT */}
      {/* Additional Target on Right */}
      <Handle type="target" position={Position.Right} id="target-right" style={{ top: '30%' }} />
      <Handle type="source" position={Position.Right} id="source-right" style={{ top: '70%' }} />

      {/* BOTTOM */}
      <Handle type="source" position={Position.Bottom} id="source-bottom" style={{ left: '60%' }} />
      <Handle type="target" position={Position.Bottom} id="target-bottom" style={{ left: '40%' }} />

      {/* LEFT */}
      {/* Additional Source on Left */}
      <Handle type="source" position={Position.Left} id="source-left" style={{ top: '70%' }} />
      <Handle type="target" position={Position.Left} id="target-left" style={{ top: '30%' }} />

      {/* Lineage Badge - floating indicator when this is the lineage target */}
      {data.lineageBadge && (
        <div
          className={nodeStyles['lineage-badge']}
          onClick={(e) => {
            e.stopPropagation()
            data.lineageBadge?.onExit?.()
          }}
          title="Click to exit lineage view"
        >
          {data.lineageBadge.direction === 'upstream' ? '⬆ Upstream' : '⬇ Downstream'}
          <span className={nodeStyles['lineage-badge-exit']}>✕</span>
        </div>
      )}

      {/* Graph Reference Badge */}
      {data.graphId && (
        <div className={nodeStyles['graph-ref-badge']} title="Linked Graph (Double click to open)">
          {iconGlyph(data.remoteIndicatorIcon, '↗')}
        </div>
      )}
    </div>
  )
})
