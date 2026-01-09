import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { MermaidDiagram } from './MermaidDiagram'

import type { TMermaidTheme } from '../core/graphSchema'

type Props = {
  content: string
  title: string
  onClose: () => void
  mermaidTheme?: TMermaidTheme
  mermaidThemeVariables?: Record<string, string>
}

const createMarkdownComponents = (
  mermaidTheme: TMermaidTheme = 'default',
  mermaidThemeVariables?: Record<string, string>
) => ({
  code({
    node: _node,
    inline,
    className,
    children,
    ...props
  }: { node?: unknown; inline?: boolean; className?: string; children?: React.ReactNode } & Record<
    string,
    unknown
  >) {
    const match = /language-(\w+)/.exec(className || '')
    const isMermaid = match && match[1] === 'mermaid'

    if (!inline && isMermaid) {
      return (
        <MermaidDiagram
          // eslint-disable-next-line @typescript-eslint/no-base-to-string
          code={String(children).replace(/\n$/, '')}
          theme={mermaidTheme}
          themeVariables={mermaidThemeVariables}
        />
      )
    }

    return (
      <code className={className} {...props}>
        {children}
      </code>
    )
  },
})

export function NodeDetailsModal({
  content,
  title,
  onClose,
  mermaidTheme = 'default',
  mermaidThemeVariables,
}: Props) {
  const [isMaximized, setIsMaximized] = useState(false)

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Use portal to render at document root for proper z-index
  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal-content ${isMaximized ? 'maximized' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <div className="modal-actions">
            <button
              className="icon-btn"
              onClick={() => setIsMaximized(!isMaximized)}
              title={isMaximized ? 'Restore' : 'Maximize'}
              aria-label={isMaximized ? 'Restore' : 'Maximize'}
            >
              <i className={`fa-solid ${isMaximized ? 'fa-compress' : 'fa-expand'}`} />
            </button>
            <button className="icon-btn" onClick={onClose} title="Close" aria-label="Close">
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        </div>
        <div className="modal-body markdown-body">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={createMarkdownComponents(mermaidTheme, mermaidThemeVariables) as any}
          >
            {content}
          </ReactMarkdown>
        </div>
      </div>
      <style>{`
                .modal-actions {
                    display: flex;
                    gap: 8px;
                }
                .icon-btn {
                    width: 36px;
                    height: 36px;
                    border-radius: 50%;
                    border: 1px solid #e5e7eb;
                    background: white;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #666;
                    transition: all 0.2s;
                }
                .icon-btn:hover {
                    background: #f5f5f5;
                    color: #333;
                }
                @media (max-width: 768px) {
                    .icon-btn {
                        width: 44px;
                        height: 44px;
                        font-size: 16px;
                    }
                }
            `}</style>
    </div>,
    document.body
  )
}
