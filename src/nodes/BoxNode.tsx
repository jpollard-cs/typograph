import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { memo, useState, useRef, useEffect } from 'react'
import { Handle, Position, NodeToolbar } from '@xyflow/react'
import { useOverflow } from '../hooks/useOverflow'
import { MermaidDiagram } from '../ui/MermaidDiagram'
import React from 'react'
import type { TMermaidTheme } from '../core/graphSchema'

type Props = {
  data: {
    label: string,
    kind: string,
    description?: string,
    bgColor?: string,
    textColor?: string,
    addNeighbor?: (kind: string, fromId: string, side: 'left' | 'right' | 'top' | 'bottom') => void,
    id?: string,
    selectionCount?: number,

    availableTypes?: Array<{ type: string, label: string, icon?: string }>,
    onOpenDetails?: (id: string) => void,
    mermaidTheme?: TMermaidTheme,
    mermaidThemeVariables?: Record<string, string>
  },
  selected?: boolean,
  id: string
}

const badgeFor = (kind: string, types: any[]) => {
  const t = types?.find(x => x.type === kind)
  if (t?.icon) {
    if (t.icon.startsWith('fa')) return <i className={t.icon} />
    return t.icon
  }

  switch (kind) {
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
  const [showMore, setShowMore] = useState(false)
  const [filter, setFilter] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(false)
  const hasDescription = !!data.description

  const descRef = useRef<HTMLDivElement>(null)
  const isOverflowing = useOverflow(descRef as React.RefObject<HTMLElement>, expanded)

  useEffect(() => {
    if (showMore) {
      setTimeout(() => inputRef.current?.focus(), 50)
    } else {
      setFilter('')
    }
  }, [showMore])

  const allTypes = data.availableTypes || []
  const quickTypes = allTypes.slice(0, 4)
  const otherTypes = allTypes.filter(t => t.label.toLowerCase().includes(filter.toLowerCase()))

  const handleBlur = () => {
    // Small delay to allow click events on the list to fire before closing
    setTimeout(() => setShowMore(false), 200)
  }

  const markdownComponents = React.useMemo(() => ({
    code({ node, inline, className, children, ...props }: any) {
      const match = /language-(\w+)/.exec(className || '')
      const isMermaid = match && match[1] === 'mermaid'

      if (!inline && isMermaid && (selected || expanded)) {
        return <MermaidDiagram
          code={String(children).replace(/\n$/, '')}
          className="mermaid-node-preview"
          onClick={e => e.stopPropagation()}
          theme={data.mermaidTheme}
          themeVariables={data.mermaidThemeVariables}
        />
      }

      return (
        <code className={className} {...props}>
          {children}
        </code>
      )
    }
  }), [selected, expanded, data.mermaidTheme, data.mermaidThemeVariables])

  return (
    <div className={`node-box kind-${data.kind} ${expanded ? 'expanded' : ''}`} style={style}>
      <NodeToolbar isVisible={!!selected && data.selectionCount === 1} position={Position.Top}>
        <div className="quick-actions">
          <div className="actions-row">
            {quickTypes.map(t => (
              <button key={t.type} onClick={() => data.addNeighbor && data.addNeighbor(t.type, id, 'right')}>
                + {t.label}
              </button>
            ))}
          </div>
          <div className="search-row">
            <div className="typeahead-wrapper">
              <input
                className="type-search-input"
                placeholder="Add other..."
                value={filter}
                onFocus={() => setShowMore(true)}
                onBlur={handleBlur}
                onChange={e => setFilter(e.target.value)}
              />
              {showMore && (
                <div className="typeahead-menu">
                  <div className="type-list">
                    {otherTypes.map(t => (
                      <button key={t.type} onMouseDown={() => {
                        data.addNeighbor && data.addNeighbor(t.type, id, 'right')
                        setShowMore(false)
                      }}>
                        <span style={{ marginRight: 6, width: 16, display: 'inline-block', textAlign: 'center' }}>
                          {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '🔹')}
                        </span>
                        {t.label}
                      </button>
                    ))}
                    {otherTypes.length === 0 && <div className="no-results">No matches</div>}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </NodeToolbar>
      <div className="node-header" style={{ color: data.textColor }}>
        <span className="emoji">{badgeFor(data.kind, allTypes)}</span>
        <span className="label">{data.label}</span>
        {hasDescription && (
          <button
            className={`expand-btn ${expanded ? 'open' : ''}`}
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded) }}
          >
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
              const isMermaidLike = !hasBackticks && (
                trimmed.match(/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|mermaid)/) ||
                (trimmed.includes('-->') || trimmed.includes('---'))
              )

              if ((selected || expanded) && isMermaidLike) {
                return <MermaidDiagram
                  code={trimmed}
                  className="mermaid-node-preview"
                  onClick={e => e.stopPropagation()}
                  theme={data.mermaidTheme}
                  themeVariables={data.mermaidThemeVariables}
                />
              }

              return (
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={markdownComponents}
                >
                  {data.description}
                </ReactMarkdown>
              )
            })()}
          </div>
          {isOverflowing && (
            <button
              className="open-details-btn"
              onClick={(e) => { e.stopPropagation(); data.onOpenDetails && data.onOpenDetails(id) }}
            >
              <i className="fa-solid fa-expand" /> Open Details
            </button>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right} />
      <Handle type="target" position={Position.Left} />

      <style>{`
        .quick-actions {
            display: flex;
            flex-direction: column;
            gap: 6px;
            gap: 6px;
            background: var(--panel);
            color: var(--ink);
            padding: 6px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            border: 1px solid var(--muted);
            min-width: 200px;
        }
        .actions-row {
            display: flex;
            gap: 4px;
            flex-wrap: wrap;
        }
        .quick-actions button {
            background: #e3f2fd;
            border: 1px solid #bbdefb;
            color: #0d47a1;
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
            flex: 1;
            text-align: center;
        }
        .quick-actions button:hover {
            background: #bbdefb;
        }
        .search-row {
            width: 100%;
        }
        .typeahead-wrapper {
            position: relative;
            width: 100%;
        }
        .type-search-input {
            width: 100%;
            padding: 6px 8px;
            border: 1px solid var(--muted);
            background: var(--bg);
            color: var(--ink);
            border-radius: 4px;
            font-size: 12px;
            box-sizing: border-box;
            outline: none;
        }
        .type-search-input:focus {
            border-color: #0d47a1;
        }
        .typeahead-menu {
            position: absolute;
            top: 100%;
            left: 0;
            right: 0;
            margin-top: 4px;
            right: 0;
            margin-top: 4px;
            background: var(--panel);
            border: 1px solid var(--muted);
            border-radius: 6px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            z-index: 1000;
        }
        .type-list {
            max-height: 150px;
            overflow-y: auto;
        }
        .type-list button {
            display: block;
            width: 100%;
            text-align: left;
            background: none !important;
            border: none !important;
            border-radius: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            color: var(--ink) !important;
            padding: 6px 12px !important;
            font-weight: normal !important;
        }
        .type-list button:hover {
            background: #f5f5f5 !important;
        }
        .no-results {
            padding: 8px;
            color: #999;
            font-size: 11px;
            text-align: center;
        }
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
          padding: 8px 12px;
          border-top: 1px solid rgba(0,0,0,0.05);
          font-size: 11px;
          color: inherit;
          opacity: 0.9;
        }
        
        .desc-preview {
          max-height: 60px;
          overflow: hidden;
          text-overflow: ellipsis;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          margin-bottom: 8px;
          white-space: pre-wrap;
        }
        
        .open-details-btn {
          width: 100%;
          padding: 4px;
          background: rgba(0,0,0,0.05);
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 10px;
          color: inherit;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }
        .open-details-btn:hover {
          background: rgba(0,0,0,0.1);
        }
        .mermaid-loading {
          padding: 4px;
          color: #666;
          font-style: italic;
        }
        .mermaid-node-preview {
          display: flex;
          justify-content: center;
          display: flex;
          justify-content: center;
          background: var(--bg);
          padding: 4px;
          padding: 4px;
          border-radius: 4px;
        }
      `}</style>
    </div>
  )
})
