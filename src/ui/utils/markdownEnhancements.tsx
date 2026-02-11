import { Children, cloneElement, isValidElement } from 'react'

import type { ComponentProps, ReactElement, ReactNode } from 'react'

type AdmonitionKind = 'note' | 'tip' | 'info' | 'warning' | 'danger' | 'caution'

const ADMONITION_KINDS = new Set<AdmonitionKind>([
  'note',
  'tip',
  'info',
  'warning',
  'danger',
  'caution',
])

const ADMONITION_LABELS: Record<AdmonitionKind, string> = {
  note: 'NOTE',
  tip: 'TIP',
  info: 'INFO',
  warning: 'WARNING',
  danger: 'DANGER',
  caution: 'CAUTION',
}

const ADMONITION_ICON_CLASSES: Record<AdmonitionKind, string> = {
  note: 'fa-circle-info',
  tip: 'fa-lightbulb',
  info: 'fa-circle-exclamation',
  warning: 'fa-triangle-exclamation',
  danger: 'fa-fire',
  caution: 'fa-triangle-exclamation',
}

const ADMONITION_MARKER_REGEX = /^\s*\[!(NOTE|TIP|INFO|WARNING|DANGER|CAUTION)\]\s*(.*)$/i

const ADMONITION_OPEN_REGEX = /^:::\s*([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+(.*))?\s*$/
const ADMONITION_CLOSE_REGEX = /^:::\s*$/

function isAdmonitionKind(value: string): value is AdmonitionKind {
  return ADMONITION_KINDS.has(value as AdmonitionKind)
}

function toAdmonitionClass(kind: AdmonitionKind): string {
  return `admonition-${kind}`
}

function mergeClassNames(...values: Array<string | undefined>): string | undefined {
  const merged = values.filter(Boolean).join(' ').trim()
  return merged.length > 0 ? merged : undefined
}

/**
 * Adds lightweight support for Docusaurus-style admonitions.
 *
 * Converts:
 * :::note Optional title
 * body
 * :::
 *
 * Into GitHub-style alert blockquotes so ReactMarkdown can parse it without extra plugins.
 */
export function preprocessMarkdownExtensions(markdown: string): string {
  const lines = markdown.split('\n')
  const output: string[] = []
  let fenceMarker: '```' | '~~~' | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const fenceMatch = line.match(/^(```|~~~)/)
    if (fenceMatch) {
      const marker = fenceMatch[1] as '```' | '~~~'
      fenceMarker = fenceMarker === marker ? null : marker
      output.push(line)
      continue
    }

    if (fenceMarker) {
      output.push(line)
      continue
    }

    const openMatch = line.match(ADMONITION_OPEN_REGEX)
    if (!openMatch) {
      output.push(line)
      continue
    }

    const kind = openMatch[1].toLowerCase()
    if (!isAdmonitionKind(kind)) {
      output.push(line)
      continue
    }

    const title = openMatch[2]?.trim() ?? ''
    const bodyLines: string[] = []
    let foundClose = false

    for (i += 1; i < lines.length; i += 1) {
      if (ADMONITION_CLOSE_REGEX.test(lines[i])) {
        foundClose = true
        break
      }
      bodyLines.push(lines[i])
    }

    output.push(`> [!${kind.toUpperCase()}]${title ? ` ${title}` : ''}`)
    if (bodyLines.length === 0) {
      output.push('>')
    } else {
      // Force a paragraph break so the marker line stays isolated in the first paragraph.
      output.push('>')
      for (const bodyLine of bodyLines) {
        output.push(bodyLine.length > 0 ? `> ${bodyLine}` : '>')
      }
    }

    // Preserve line count parity with the closing ::: line for source-line annotations.
    if (foundClose) output.push('')
  }

  return output.join('\n')
}

type ParsedAdmonition = {
  kind: AdmonitionKind
  title: string
}

function parseAdmonitionMarker(text: string): ParsedAdmonition | null {
  const match = text.match(ADMONITION_MARKER_REGEX)
  if (!match) return null

  const kind = match[1].toLowerCase()
  if (!isAdmonitionKind(kind)) return null

  return {
    kind,
    title: match[2]?.trim() ?? '',
  }
}

function hasRenderableContent(node: ReactNode): boolean {
  if (node === null || node === undefined || node === false) return false
  if (typeof node === 'string') return node.trim().length > 0
  return true
}

function isWhitespaceTextNode(node: ReactNode): node is string {
  return typeof node === 'string' && node.trim().length === 0
}

function extractAdmonitionFromFirstParagraph(paragraph: ReactElement<{ children?: ReactNode }>): {
  admonition: ParsedAdmonition
  restParagraph: ReactElement | null
} | null {
  const paragraphChildren = Children.toArray(paragraph.props.children)
  let markerIndex = -1
  let parsedMarker: ParsedAdmonition | null = null

  for (let i = 0; i < paragraphChildren.length; i += 1) {
    const child = paragraphChildren[i]
    if (isWhitespaceTextNode(child)) {
      continue
    }

    if (typeof child !== 'string') {
      if (hasRenderableContent(child)) return null
      continue
    }

    const parsed = parseAdmonitionMarker(child)
    if (!parsed) return null
    markerIndex = i
    parsedMarker = parsed
    break
  }

  if (markerIndex < 0 || !parsedMarker) {
    return null
  }

  const updatedChildren = parsedMarker.title
    ? paragraphChildren.map((entry, index) => (index === markerIndex ? '' : entry))
    : paragraphChildren.filter((_, index) => index !== markerIndex)

  const hasRemaining = updatedChildren.some(hasRenderableContent)
  const restParagraph = hasRemaining ? cloneElement(paragraph, undefined, ...updatedChildren) : null
  return {
    admonition: parsedMarker,
    restParagraph,
  }
}

function admonitionBlockquoteRenderer({
  children,
  className,
  ...props
}: ComponentProps<'blockquote'>) {
  const quoteChildren = Children.toArray(children)
  const firstMeaningfulChildIndex = quoteChildren.findIndex((child) => !isWhitespaceTextNode(child))
  if (firstMeaningfulChildIndex === -1) {
    return (
      <blockquote className={className} {...props}>
        {children}
      </blockquote>
    )
  }

  const firstChild = quoteChildren[firstMeaningfulChildIndex]

  if (
    !isValidElement(firstChild) ||
    typeof firstChild.type !== 'string' ||
    firstChild.type !== 'p'
  ) {
    return (
      <blockquote className={className} {...props}>
        {children}
      </blockquote>
    )
  }

  const extracted = extractAdmonitionFromFirstParagraph(
    firstChild as ReactElement<{ children?: ReactNode }>
  )
  if (!extracted) {
    return (
      <blockquote className={className} {...props}>
        {children}
      </blockquote>
    )
  }

  const { admonition, restParagraph } = extracted
  const bodyChildren = [
    ...(restParagraph ? [restParagraph] : []),
    ...quoteChildren.slice(firstMeaningfulChildIndex + 1),
  ]
  const heading = admonition.title || ADMONITION_LABELS[admonition.kind]

  return (
    <blockquote
      className={mergeClassNames('admonition', toAdmonitionClass(admonition.kind), className)}
      data-admonition-kind={admonition.kind}
      {...props}
    >
      <p className="admonition-title">
        <i
          aria-hidden="true"
          className={mergeClassNames(
            'admonition-icon',
            'fa-solid',
            ADMONITION_ICON_CLASSES[admonition.kind]
          )}
        />
        <span className="admonition-title-text">{heading}</span>
      </p>
      {bodyChildren.length > 0 ? bodyChildren : null}
    </blockquote>
  )
}

function markdownLinkRenderer({ href, rel, target, children, ...props }: ComponentProps<'a'>) {
  const isExternal = Boolean(href && /^(https?:)?\/\//i.test(href))
  const mergedRel = isExternal ? [rel, 'noopener', 'noreferrer'].filter(Boolean).join(' ') : rel

  return (
    <a href={href} target={isExternal ? '_blank' : target} rel={mergedRel || undefined} {...props}>
      {children}
    </a>
  )
}

function markdownImageRenderer({
  src,
  alt,
  loading,
  decoding,
  className,
  ...props
}: ComponentProps<'img'>) {
  return (
    <img
      src={src}
      alt={alt || ''}
      loading={loading ?? 'lazy'}
      decoding={decoding ?? 'async'}
      className={mergeClassNames('markdown-media', className)}
      {...props}
    />
  )
}

export function createMarkdownEnhancementComponents() {
  return {
    a: markdownLinkRenderer,
    blockquote: admonitionBlockquoteRenderer,
    img: markdownImageRenderer,
  }
}
