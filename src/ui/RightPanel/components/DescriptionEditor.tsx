import { highlight, languages } from 'prismjs'
import { useState } from 'react'
import Editor from 'react-simple-code-editor'

import 'prismjs/components/prism-markdown'
import 'prismjs/themes/prism-tomorrow.css'

import { MermaidDiagram } from '../../MermaidDiagram'

import type { TGraphDoc } from '../../../core/graphSchema'

export interface DescriptionEditorProps {
  value: string
  onChange: (value: string) => void
  doc: TGraphDoc
}

/**
 * Markdown editor with live Mermaid diagram preview
 */
export function DescriptionEditor({ value, onChange, doc }: DescriptionEditorProps) {
  const [cursorOffset, setCursorOffset] = useState(0)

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

  const activeMermaidCode = findActiveMermaidBlock(value, cursorOffset)

  return (
    <div className="form-group description-group">
      <label>Description</label>
      <div className="editor-wrapper">
        <Editor
          value={value}
          onValueChange={onChange}
          highlight={(code) => highlight(code, languages.markdown, 'markdown')}
          padding={10}
          className="code-editor"
          textareaClassName="code-editor-textarea"
          onKeyDown={(e) => {
            // Capture cursor position on key events
            const target = e.target as HTMLTextAreaElement
            setCursorOffset(target.selectionStart)
          }}
          onClick={(e) => {
            // Capture cursor position on click
            const target = e.target as HTMLTextAreaElement
            setCursorOffset(target.selectionStart)
          }}
          style={{
            fontFamily: '"Fira Code", "Fira Mono", monospace',
            fontSize: 12,
            backgroundColor: '#f8f9fa',
            borderRadius: 4,
            border: '1px solid #ddd',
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
            theme={doc.configuration?.appearance?.mermaidTheme || 'default'}
            themeVariables={doc.configuration?.appearance?.mermaidThemeVariables}
          />
        </div>
      )}
      <style>{`
        /* PrismJS syntax highlighting for markdown in code editor */
        .code-editor .token.title.important,
        .code-editor .token.title {
          color: #c792ea;
          font-weight: bold;
        }
        .code-editor .token.bold {
          color: #f07178;
          font-weight: bold;
        }
        .code-editor .token.italic {
          color: #c3e88d;
          font-style: italic;
        }
        .code-editor .token.url,
        .code-editor .token.link {
          color: #89ddff;
          text-decoration: underline;
        }
        .code-editor .token.code-snippet {
          color: #f78c6c;
          background: rgba(0, 0, 0, 0.05);
          padding: 2px 4px;
          border-radius: 3px;
        }
        .code-editor .token.keyword {
          color: #c792ea;
        }
        .code-editor .token.string {
          color: #c3e88d;
        }
        .code-editor .token.code {
          color: #f78c6c;
        }
        .code-editor .token.punctuation {
          color: #89ddff;
        }
        .code-editor .token.list.punctuation {
          color: #f07178;
          font-weight: bold;
        }
        .code-editor .token.blockquote.punctuation {
          color: #697098;
        }
      `}</style>
    </div>
  )
}
