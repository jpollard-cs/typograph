import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import ReactMarkdown from 'react-markdown'
import Editor from 'react-simple-code-editor'
import remarkGfm from 'remark-gfm'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import { resolveMermaidAppearanceConfig } from '../../../core/themeUtils'
import { MermaidDiagram } from '../../MermaidDiagram'
import Prism from '../../utils/prism-setup'

import type { TGraphDoc } from '../../../core/graphSchema'
import type { ComponentProps } from 'react'

export interface DescriptionEditorProps {
  value: string
  onChange: (value: string) => void
  doc: TGraphDoc
  onOpenDetails?: () => void
  previewMode?: boolean
  previewEditorSide?: 'left' | 'right'
}

// Export constant for testing
export const DEBOUNCE_DELAY = INPUT_DEBOUNCE_DELAY

/**
 * Markdown editor with live Mermaid diagram preview
 */
export function DescriptionEditor({
  value,
  onChange,
  doc,
  onOpenDetails,
  previewMode = false,
  previewEditorSide = 'left',
}: DescriptionEditorProps) {
  // Use local state to prevent cursor jumping - only sync from props when not editing
  const [localValue, setLocalValue] = useState(value)
  const [isEditing, setIsEditing] = useState(false)
  const [cursorOffset, setCursorOffset] = useState(0)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const editorWrapperRef = useRef<HTMLDivElement | null>(null)
  const livePreviewRef = useRef<HTMLDivElement | null>(null)

  // Sync from props only when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setLocalValue(value)
    }
  }, [value, isEditing])

  // Debounced onChange to parent
  const handleChange = useCallback(
    (newValue: string) => {
      setLocalValue(newValue)
      setIsEditing(true)

      // Clear existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      // Debounce the onChange call
      timeoutRef.current = setTimeout(() => {
        onChange(newValue)
        // Don't set isEditing = false here anymore
      }, DEBOUNCE_DELAY)
    },
    [onChange]
  )

  const handleFocus = useCallback(() => {
    setIsEditing(true)
  }, [])

  const handleBlur = useCallback(() => {
    // Clear any pending debounce
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    // Flush current value to parent
    onChange(localValue)
    setIsEditing(false)
  }, [localValue, onChange])

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  // Find the mermaid block that contains the cursor
  const findActiveMermaidBlock = (text: string, cursor: number) => {
    // Relaxed regex: allows optional newline before closing backticks
    const regex = /```mermaid\n([\s\S]*?)```/g
    let match
    while ((match = regex.exec(text)) !== null) {
      const start = match.index
      const end = start + match[0].length
      // If cursor is inside this block (or just after it), show this one
      if (cursor >= start && cursor <= end) {
        return match[1]
      }
    }
    // Fallback: if no cursor-active block, show the first one found (if any)
    const firstMatch = text.match(/```mermaid\n([\s\S]*?)```/)
    return firstMatch ? firstMatch[1] : ''
  }

  const activeMermaidCode = findActiveMermaidBlock(localValue, cursorOffset)
  const mermaidConfig = useMemo(
    () =>
      resolveMermaidAppearanceConfig(doc.theme, {
        mermaidTheme: doc.configuration?.appearance?.mermaidTheme,
        mermaidThemeVariables: doc.configuration?.appearance?.mermaidThemeVariables,
      }),
    [
      doc.theme,
      doc.configuration?.appearance?.mermaidTheme,
      doc.configuration?.appearance?.mermaidThemeVariables,
    ]
  )

  const markdownComponents = useMemo(
    () => ({
      code({
        inline,
        className,
        children,
        ...props
      }: ComponentProps<'code'> & { inline?: boolean }) {
        const match = /language-(\w+)/.exec(className || '')
        const lang = match ? match[1] : ''
        const isMermaid = lang === 'mermaid'
        const childrenText =
          typeof children === 'string'
            ? children
            : Array.isArray(children)
              ? children.filter((c): c is string => typeof c === 'string').join('')
              : ''

        if (!inline && isMermaid) {
          return (
            <MermaidDiagram
              code={childrenText.replace(/\n$/, '')}
              className="mermaid-render-area"
              theme={mermaidConfig.theme}
              themeVariables={mermaidConfig.themeVariables}
              darkMode={mermaidConfig.darkMode}
            />
          )
        }

        if (!inline && lang && Prism.languages[lang]) {
          try {
            const highlighted = Prism.highlight(childrenText, Prism.languages[lang], lang)
            return (
              <code
                className={className}
                dangerouslySetInnerHTML={{ __html: highlighted }}
                {...props}
              />
            )
          } catch {
            // Fall through to plain rendering when highlighting fails.
          }
        }

        return (
          <code className={className} {...props}>
            {children}
          </code>
        )
      },
    }),
    [mermaidConfig.theme, mermaidConfig.themeVariables, mermaidConfig.darkMode]
  )

  const isRawMermaidDocument = useMemo(() => {
    const trimmed = localValue.trim()
    const hasBackticks = trimmed.includes('```')
    if (!trimmed || hasBackticks) return false

    return Boolean(
      trimmed.match(
        /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)/m
      ) ||
      trimmed.includes('-->') ||
      trimmed.includes('---')
    )
  }, [localValue])

  const getEditorScrollElement = useCallback(() => {
    const wrapper = editorWrapperRef.current
    if (!wrapper) return null

    const previewTextarea = wrapper.querySelector('.description-preview-textarea')
    if (previewTextarea) return previewTextarea

    const editorTextarea = wrapper.querySelector('.code-editor-textarea')
    if (editorTextarea) return editorTextarea

    return wrapper
  }, [])

  const syncPreviewScroll = useCallback(() => {
    if (!previewMode) return

    const editorScrollElement = getEditorScrollElement()
    const previewEl = livePreviewRef.current
    if (!editorScrollElement || !previewEl) return

    const editorScrollable = editorScrollElement.scrollHeight - editorScrollElement.clientHeight
    const previewScrollable = previewEl.scrollHeight - previewEl.clientHeight
    if (editorScrollable <= 0 || previewScrollable <= 0) {
      previewEl.scrollTop = 0
      return
    }

    const scrollRatio = editorScrollElement.scrollTop / editorScrollable
    previewEl.scrollTop = scrollRatio * previewScrollable
  }, [getEditorScrollElement, previewMode])

  useEffect(() => {
    if (!previewMode) return

    const editorScrollElement = getEditorScrollElement()
    if (!editorScrollElement) return

    const handleScroll = () => syncPreviewScroll()
    editorScrollElement.addEventListener('scroll', handleScroll, { passive: true })
    syncPreviewScroll()

    return () => {
      editorScrollElement.removeEventListener('scroll', handleScroll)
    }
  }, [previewMode, previewEditorSide, getEditorScrollElement, syncPreviewScroll])

  useEffect(() => {
    if (!previewMode) return

    const scrollElement = getEditorScrollElement()
    if (!scrollElement) return

    const handleWheel = (event: Event) => {
      if (!(event instanceof WheelEvent)) return
      const hasOverflow = scrollElement.scrollHeight > scrollElement.clientHeight + 1
      if (!hasOverflow) return
      event.preventDefault()
      scrollElement.scrollTop += event.deltaY
      syncPreviewScroll()
    }

    scrollElement.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      scrollElement.removeEventListener('wheel', handleWheel)
    }
  }, [previewMode, previewEditorSide, getEditorScrollElement, syncPreviewScroll])

  useEffect(() => {
    if (!previewMode) return
    syncPreviewScroll()
  }, [previewMode, localValue, syncPreviewScroll])

  const editorPane = (
    <div className="description-pane description-pane-editor">
      <div className="editor-wrapper" ref={editorWrapperRef}>
        {previewMode ? (
          <textarea
            className="description-preview-textarea"
            value={localValue}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyUp={(e) => {
              const target = e.target as HTMLTextAreaElement
              setCursorOffset(target.selectionStart)
            }}
            onClick={(e) => {
              const target = e.target as HTMLTextAreaElement
              setCursorOffset(target.selectionStart)
            }}
            spellCheck={false}
          />
        ) : (
          <Editor
            value={localValue}
            onValueChange={handleChange}
            highlight={(code) => Prism.highlight(code, Prism.languages.markdown, 'markdown')}
            preClassName="language-markdown"
            padding={10}
            className="code-editor"
            textareaClassName="code-editor-textarea"
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyUp={(e) => {
              // Update cursor position state
              const target = e.target as HTMLTextAreaElement
              setCursorOffset(target.selectionStart)
            }}
            onClick={(e) => {
              // Update cursor position state on click
              const target = e.target as HTMLTextAreaElement
              setCursorOffset(target.selectionStart)
            }}
            style={{
              fontFamily: '"Fira Code", "Fira Mono", monospace',
              fontSize: 12,
              backgroundColor: 'var(--bg, #f8f9fa)',
              color: 'var(--ink, #202124)',
              borderRadius: 4,
              border: '1px solid var(--border, #ddd)',
              minHeight: '100px',
            }}
          />
        )}
      </div>
    </div>
  )

  const livePreviewPane = (
    <div className="description-pane description-preview-pane" ref={livePreviewRef}>
      {isRawMermaidDocument ? (
        <MermaidDiagram
          code={localValue.trim()}
          className="mermaid-render-area"
          theme={mermaidConfig.theme}
          themeVariables={mermaidConfig.themeVariables}
          darkMode={mermaidConfig.darkMode}
        />
      ) : (
        <div className="markdown-body description-markdown-preview">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {localValue || '*No description yet.*'}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )

  return (
    <div className="form-group description-group">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label>Description</label>
        {onOpenDetails && (
          <button
            className="btn-icon-text"
            onClick={onOpenDetails}
            title="Open in full screen modal"
            style={{
              fontSize: '11px',
              padding: '2px 6px',
              height: 'auto',
              background: 'transparent',
              border: 'none',
              color: 'var(--accent)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <i className="fa-solid fa-expand" />
            Preview
          </button>
        )}
      </div>

      {previewMode ? (
        <div
          className={`description-preview-split ${previewEditorSide === 'right' ? 'editor-right' : 'editor-left'}`}
        >
          {previewEditorSide === 'right' ? (
            <>
              {livePreviewPane}
              {editorPane}
            </>
          ) : (
            <>
              {editorPane}
              {livePreviewPane}
            </>
          )}
        </div>
      ) : (
        editorPane
      )}

      {!previewMode && activeMermaidCode && (
        <div className="mermaid-preview-container">
          <div className="mermaid-preview-header">
            <span className="mermaid-status">
              <div className="status-dot valid" />
              Mermaid Preview
            </span>
          </div>
          <MermaidDiagram
            code={activeMermaidCode}
            className="mermaid-render-area"
            theme={mermaidConfig.theme}
            themeVariables={mermaidConfig.themeVariables}
            darkMode={mermaidConfig.darkMode}
          />
        </div>
      )}
    </div>
  )
}
