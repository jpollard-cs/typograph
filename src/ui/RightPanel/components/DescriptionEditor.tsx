import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import Editor from 'react-simple-code-editor'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import { resolveMermaidAppearanceConfig } from '../../../core/themeUtils'
import { MermaidDiagram } from '../../MermaidDiagram'
import Prism from '../../utils/prism-setup'

import type { TGraphDoc } from '../../../core/graphSchema'

export interface DescriptionEditorProps {
  value: string
  onChange: (value: string) => void
  doc: TGraphDoc
  onOpenDetails?: () => void
}

// Export constant for testing
export const DEBOUNCE_DELAY = INPUT_DEBOUNCE_DELAY

/**
 * Markdown editor with live Mermaid diagram preview
 */
export function DescriptionEditor({ value, onChange, doc, onOpenDetails }: DescriptionEditorProps) {
  // Use local state to prevent cursor jumping - only sync from props when not editing
  const [localValue, setLocalValue] = useState(value)
  const [isEditing, setIsEditing] = useState(false)
  const [cursorOffset, setCursorOffset] = useState(0)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)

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
      <div className="editor-wrapper">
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
      </div>
      {activeMermaidCode && (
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
