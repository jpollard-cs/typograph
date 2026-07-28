import { useState, useEffect, useId, useMemo, memo } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import { createMarkdownComponents } from './markdown/createMarkdownComponents'
import { MarkdownPreviewLimitNotice } from './markdown/MarkdownPreviewLimitNotice'
import { assessMarkdownPreview } from './markdown/previewPolicy'
import { annotateMarkdownSourceLines } from './RightPanel/components/descriptionEditor/shared'
import { preprocessMarkdownExtensions } from './utils/markdownEnhancements'

import type { TMermaidTheme } from '../core/graphSchema'

const MARKDOWN_REMARK_PLUGINS = [remarkGfm, annotateMarkdownSourceLines]

type Props = {
  content: string
  title: string
  onClose: () => void
  mermaidTheme?: TMermaidTheme
  mermaidThemeVariables?: Record<string, string>
  mermaidDarkMode?: boolean
}

export const NodeDetailsModal = memo(function NodeDetailsModal({
  content,
  title,
  onClose,
  mermaidTheme = 'default',
  mermaidThemeVariables,
  mermaidDarkMode,
}: Props) {
  const [isMaximized, setIsMaximized] = useState(false)
  const titleId = useId()
  const previewAssessment = useMemo(() => assessMarkdownPreview(content), [content])

  // Close on Escape key (skip when a higher-priority share dialog is open)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (document.body.hasAttribute('data-viz-fullscreen-open')) return
      if (document.body.hasAttribute('data-mermaid-fullscreen-open')) return
      if (document.querySelector('.share-url-modal-overlay')) return
      onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Memoize markdown components to prevent re-mounting on every render
  const markdownComponents = useMemo(() => {
    if (!previewAssessment.supported) return null
    return createMarkdownComponents({
      sourceMarkdown: content,
      mermaid: {
        className: 'mermaid-modal-preview',
        theme: mermaidTheme,
        themeVariables: mermaidThemeVariables,
        darkMode: mermaidDarkMode,
      },
    })
  }, [content, mermaidTheme, mermaidThemeVariables, mermaidDarkMode, previewAssessment])
  const renderedContent = useMemo(
    () => (previewAssessment.supported ? preprocessMarkdownExtensions(content) : ''),
    [content, previewAssessment]
  )

  // Use portal to render at document root for proper z-index
  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className={`modal-content ${isMaximized ? 'maximized' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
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
          {previewAssessment.supported ? (
            <ReactMarkdown
              remarkPlugins={MARKDOWN_REMARK_PLUGINS}
              components={markdownComponents ?? undefined}
            >
              {renderedContent}
            </ReactMarkdown>
          ) : (
            <MarkdownPreviewLimitNotice assessment={previewAssessment} />
          )}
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
})
