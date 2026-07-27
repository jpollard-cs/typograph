import { isValidElement } from 'react'

import { pluginRegistry } from '../../core/plugins/registry'
import { MermaidDiagram } from '../MermaidDiagram'
import { createMarkdownEnhancementComponents } from '../utils/markdownEnhancements'
import Prism from '../utils/prism-setup'
import { markdownVisualizationRegistry } from './visualizations/builtinRegistry'
import { MarkdownVisualizationBlock } from './visualizations/MarkdownVisualizationBlock'

import type { TMermaidTheme } from '../../core/graphSchema'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import type { Components } from 'react-markdown'

export interface MarkdownCodeFormatRequest {
  readonly language: string
  readonly source: string
  readonly sourceStartLine: number
  readonly sourceEndLine: number
}

export interface MarkdownCodeFormatAction {
  readonly pendingKey: string | null
  readonly onFormat: (request: MarkdownCodeFormatRequest) => void | Promise<void>
}

interface CreateMarkdownComponentsRequest {
  readonly sourceMarkdown?: string
  readonly mermaid: {
    readonly theme: TMermaidTheme
    readonly themeVariables?: Record<string, string>
    readonly darkMode?: boolean
    readonly className: string
  }
  readonly formatAction?: MarkdownCodeFormatAction
}

type MarkdownCodeProps = ComponentProps<'code'> & {
  readonly node?: unknown
  readonly inline?: boolean
}

function languageFromClassName(className: string | undefined): string {
  return /(?:^|\s)language-([^\s]+)/.exec(className ?? '')?.[1]?.toLowerCase() ?? ''
}

function codeText(children: ReactNode): string {
  if (typeof children === 'string') return children
  if (Array.isArray(children)) {
    return children.filter((child): child is string => typeof child === 'string').join('')
  }
  return ''
}

function sourceLine(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const parsed = Number.parseInt(value, 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function unwrappedLanguage(children: ReactNode): string {
  if (!isValidElement(children)) return ''
  return languageFromClassName((children as ReactElement<{ className?: string }>).props.className)
}

export function createMarkdownComponents({
  sourceMarkdown,
  mermaid,
  formatAction,
}: CreateMarkdownComponentsRequest): Components {
  return {
    ...createMarkdownEnhancementComponents({ sourceMarkdown }),
    pre({ children, ...props }) {
      const language = unwrappedLanguage(children)
      if (language === 'mermaid' || markdownVisualizationRegistry.findByLanguage(language)) {
        return <>{children}</>
      }
      return <pre {...props}>{children}</pre>
    },
    code({ node: _node, inline, className, children, ...props }: MarkdownCodeProps) {
      const language = languageFromClassName(className)
      const sourceStartValue = (props as Record<string, unknown>)['data-source-start']
      const sourceEndValue = (props as Record<string, unknown>)['data-source-end']
      const sourceStartLine = sourceLine(sourceStartValue)
      const sourceEndLine = sourceLine(sourceEndValue)
      const text = codeText(children)

      if (!inline && language === 'mermaid') {
        return (
          <div data-source-start={sourceStartValue} data-source-end={sourceEndValue}>
            <MermaidDiagram
              code={text.replace(/\n$/, '')}
              className={mermaid.className}
              theme={mermaid.theme}
              themeVariables={mermaid.themeVariables}
              darkMode={mermaid.darkMode}
            />
          </div>
        )
      }

      const visualization = !inline
        ? markdownVisualizationRegistry.findByLanguage(language)
        : undefined
      if (visualization) {
        return (
          <div data-source-start={sourceStartValue} data-source-end={sourceEndValue}>
            <MarkdownVisualizationBlock
              plugin={visualization}
              language={language}
              source={text.replace(/\n$/, '')}
            />
          </div>
        )
      }

      const codeBlockKey =
        sourceStartLine !== null && sourceEndLine !== null
          ? `${sourceStartLine}:${sourceEndLine}:${language}`
          : null
      const formatter = !inline ? pluginRegistry.findCodeBlockFormatterPlugin(language) : undefined
      let codeElement: ReactNode
      if (!inline && language && Prism.languages[language]) {
        try {
          const highlighted = Prism.highlight(text, Prism.languages[language], language)
          codeElement = (
            <code
              className={className}
              dangerouslySetInnerHTML={{ __html: highlighted }}
              {...props}
            />
          )
        } catch {
          codeElement = (
            <code className={className} {...props}>
              {children}
            </code>
          )
        }
      } else {
        codeElement = (
          <code className={className} {...props}>
            {children}
          </code>
        )
      }

      if (
        !formatter ||
        !formatAction ||
        !codeBlockKey ||
        sourceStartLine === null ||
        sourceEndLine === null
      ) {
        return codeElement
      }

      const isPending = formatAction.pendingKey === codeBlockKey
      return (
        <span className="markdown-code-block-shell has-format-action">
          <button
            type="button"
            className="markdown-code-format-button"
            // Taking focus here blurs the editor, and the resulting re-render replaces this button
            // between mousedown and mouseup so the click never lands. Keeping focus where it is
            // also stops the panes resynchronising underneath the block being formatted.
            onMouseDown={(event) => {
              event.preventDefault()
            }}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void formatAction.onFormat({
                language,
                source: text,
                sourceStartLine,
                sourceEndLine,
              })
            }}
            aria-label={`Format ${language} code block`}
            title={`Format ${language} code block`}
            disabled={isPending}
          >
            {isPending ? 'Formatting…' : 'Format'}
          </button>
          {codeElement}
        </span>
      )
    },
  }
}
