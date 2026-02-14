import { Children, cloneElement, createElement, isValidElement } from 'react'

import type { ComponentProps, MouseEvent as ReactMouseEvent, ReactElement, ReactNode } from 'react'

type AdmonitionKind = 'note' | 'tip' | 'info' | 'warning' | 'danger' | 'caution' | 'details'

const ADMONITION_KINDS = new Set<AdmonitionKind>([
  'note',
  'tip',
  'info',
  'warning',
  'danger',
  'caution',
  'details',
])

const ADMONITION_LABELS: Record<AdmonitionKind, string> = {
  note: 'NOTE',
  tip: 'TIP',
  info: 'INFO',
  warning: 'WARNING',
  danger: 'DANGER',
  caution: 'CAUTION',
  details: 'DETAILS',
}

const ADMONITION_ICON_CLASSES: Record<AdmonitionKind, string> = {
  note: 'fa-circle-info',
  tip: 'fa-lightbulb',
  info: 'fa-circle-exclamation',
  warning: 'fa-triangle-exclamation',
  danger: 'fa-fire',
  caution: 'fa-triangle-exclamation',
  details: 'fa-angles-down',
}

const ADMONITION_MARKER_REGEX = /^\s*\[!(NOTE|TIP|INFO|WARNING|DANGER|CAUTION|DETAILS)\]\s*(.*)$/i
const TOC_MARKER_REGEX = /^\s*(\[TOC\]|\[\[toc\]\]|<!--\s*toc\s*-->)\s*$/i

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

function toHeadingSlug(input: string): string {
  const normalized = input
    .trim()
    .toLowerCase()
    .replace(/`+/g, '')
    .replace(/[*_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return normalized || 'section'
}

function stripHeadingText(headingText: string): string {
  return headingText
    .replace(/\s+#+\s*$/, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
}

type TocEntry = {
  level: number
  title: string
  slug: string
  line: number
}

type TocRenderEntry = TocEntry & {
  depth: number
}

function collectHeadingEntries(markdown: string): TocEntry[] {
  const lines = markdown.split('\n')
  const headings: TocEntry[] = []
  const slugCounts = new Map<string, number>()
  let fenceMarker: '```' | '~~~' | null = null

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const fenceMatch = line.match(/^(```|~~~)/)
    if (fenceMatch) {
      const marker = fenceMatch[1] as '```' | '~~~'
      fenceMarker = fenceMarker === marker ? null : marker
      continue
    }

    if (fenceMarker) continue

    const headingMatch = line.match(/^\s*(#{1,6})\s+(.+?)\s*$/)
    if (!headingMatch) continue

    const level = headingMatch[1].length
    const title = stripHeadingText(headingMatch[2])
    if (!title) continue

    const baseSlug = toHeadingSlug(title)
    const count = slugCounts.get(baseSlug) ?? 0
    slugCounts.set(baseSlug, count + 1)
    const slug = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`
    headings.push({ level, title, slug, line: i + 1 })
  }

  return headings
}

function buildTocRenderEntries(headings: TocEntry[]): TocRenderEntry[] {
  if (headings.length === 0) return []

  const filtered = headings.some((heading) => heading.level >= 2)
    ? headings.filter((heading) => heading.level >= 2)
    : headings

  const minLevel = Math.min(...filtered.map((heading) => heading.level))
  return filtered.map((heading) => ({
    ...heading,
    depth: Math.max(0, heading.level - minLevel),
  }))
}

/**
 * Adds lightweight support for markdown extras:
 * - Docusaurus-style admonitions (`:::note`, etc.)
 * - Collapsible details blocks (`:::details Title`)
 * - Table of contents marker (`[TOC]`, `[[toc]]`, `<!-- toc -->`) rendered in component layer
 *
 * Admonitions/details are converted into GitHub-style alert blockquotes so ReactMarkdown can parse
 * them without additional parser plugins.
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
      output.push('>')
      for (const bodyLine of bodyLines) {
        output.push(bodyLine.length > 0 ? `> ${bodyLine}` : '>')
      }
    }

    if (foundClose) output.push('')
  }

  return output.join('\n')
}

type ParsedAdmonition = {
  kind: AdmonitionKind
  title: string
  remainder: string
}

function parseAdmonitionMarker(text: string): ParsedAdmonition | null {
  const normalized = text.replace(/\r\n?/g, '\n')
  const newlineIndex = normalized.indexOf('\n')
  const markerLine = newlineIndex >= 0 ? normalized.slice(0, newlineIndex) : normalized
  const remainder = newlineIndex >= 0 ? normalized.slice(newlineIndex + 1) : ''

  const match = markerLine.match(ADMONITION_MARKER_REGEX)
  if (!match) return null

  const kind = match[1].toLowerCase()
  if (!isAdmonitionKind(kind)) return null

  return {
    kind,
    title: match[2]?.trim() ?? '',
    remainder,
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
    if (isWhitespaceTextNode(child)) continue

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

  if (markerIndex < 0 || !parsedMarker) return null

  const markerReplacement =
    parsedMarker.remainder.trim().length > 0
      ? parsedMarker.remainder
      : parsedMarker.title
        ? ''
        : null

  const updatedChildren = paragraphChildren.flatMap((entry, index) => {
    if (index !== markerIndex) return [entry]
    if (markerReplacement === null) return []
    return [markerReplacement]
  })

  const hasRemaining = updatedChildren.some(hasRenderableContent)
  const restParagraph = hasRemaining ? cloneElement(paragraph, undefined, ...updatedChildren) : null
  return { admonition: parsedMarker, restParagraph }
}

function renderAdmonitionBlock(
  admonition: ParsedAdmonition,
  className: string | undefined,
  props: ComponentProps<'blockquote'>,
  bodyChildren: ReactNode[]
) {
  const heading = admonition.title || ADMONITION_LABELS[admonition.kind]

  if (admonition.kind === 'details') {
    return (
      <details
        className={mergeClassNames(
          'admonition',
          'markdown-details',
          toAdmonitionClass(admonition.kind),
          className
        )}
        data-admonition-kind={admonition.kind}
      >
        <summary className="admonition-title markdown-details-summary">
          <span className="markdown-details-chevron" aria-hidden="true">
            <i className="fa-solid fa-chevron-right" />
          </span>
          <span className="admonition-title-text">{heading}</span>
          <span className="markdown-details-state" aria-hidden="true">
            <span className="is-closed">Collapsed</span>
            <span className="is-open">Expanded</span>
          </span>
        </summary>
        <div className="markdown-details-region">
          <div className="markdown-details-content">
            {bodyChildren.length > 0 ? bodyChildren : null}
          </div>
        </div>
      </details>
    )
  }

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
  if (!isValidElement(firstChild)) {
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

  return renderAdmonitionBlock(admonition, className, props, bodyChildren)
}

function isTocMarkerText(value: string): boolean {
  return TOC_MARKER_REGEX.test(value.trim())
}

function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }
  return value.replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1')
}

function resolveLocalAnchorTarget(anchorEl: HTMLAnchorElement, anchor: string): HTMLElement | null {
  const escapedAnchor = escapeCssIdentifier(anchor)
  const scopedRoots = [
    anchorEl.closest<HTMLElement>('.description-preview-pane'),
    anchorEl.closest<HTMLElement>('.modal-body'),
    anchorEl.closest<HTMLElement>('.markdown-body'),
  ]

  for (const root of scopedRoots) {
    if (!root) continue
    const scopedTarget = root.querySelector<HTMLElement>(`#${escapedAnchor}`)
    if (scopedTarget) return scopedTarget
  }

  return document.getElementById(anchor)
}

function resolveAnchorScrollContainer(
  anchorEl: HTMLAnchorElement,
  targetEl: HTMLElement
): HTMLElement | null {
  const nearestScrollable = anchorEl.closest<HTMLElement>('.description-preview-pane, .modal-body')
  if (nearestScrollable && nearestScrollable.contains(targetEl)) {
    return nearestScrollable
  }

  const targetScrollable = targetEl.closest<HTMLElement>('.description-preview-pane, .modal-body')
  if (targetScrollable) return targetScrollable

  return null
}

function handleLocalAnchorNavigation(event: ReactMouseEvent<HTMLAnchorElement>, href: string) {
  if (!href.startsWith('#')) return
  event.preventDefault()

  const anchor = decodeURIComponent(href.slice(1)).trim()
  if (!anchor) return

  const targetEl = resolveLocalAnchorTarget(event.currentTarget, anchor)
  if (!targetEl) return

  const scrollContainer = resolveAnchorScrollContainer(event.currentTarget, targetEl)
  if (scrollContainer) {
    const top =
      targetEl.getBoundingClientRect().top -
      scrollContainer.getBoundingClientRect().top +
      scrollContainer.scrollTop
    scrollContainer.scrollTo({
      top: Math.max(0, top - 8),
      behavior: 'smooth',
    })
    return
  }

  targetEl.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' })
}

function markdownLinkRenderer({ href, rel, target, children, ...props }: ComponentProps<'a'>) {
  const isExternal = Boolean(href && /^(https?:)?\/\//i.test(href))
  const mergedRel = isExternal ? [rel, 'noopener', 'noreferrer'].filter(Boolean).join(' ') : rel
  const isLocalAnchor = Boolean(href?.startsWith('#'))

  const handleLocalAnchorClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (!href) return
    handleLocalAnchorNavigation(event, href)
  }

  const handleLocalAnchorMouseDown = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    // Keep editor focus stable so preview interactions do not reset synced state.
    event.preventDefault()
  }

  return (
    <a
      {...props}
      href={href}
      target={isExternal ? '_blank' : target}
      rel={mergedRel || undefined}
      onMouseDown={isLocalAnchor ? handleLocalAnchorMouseDown : props.onMouseDown}
      onClick={isLocalAnchor ? handleLocalAnchorClick : props.onClick}
    >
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

function flattenNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) {
    const entries = node as ReactNode[]
    return entries.map((entry) => flattenNodeText(entry)).join(' ')
  }
  if (isValidElement(node)) {
    const children = (node as ReactElement<{ children?: ReactNode }>).props.children
    return flattenNodeText(children)
  }
  return ''
}

function createHeadingRenderer(
  tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6',
  slugBySourceLine: Map<number, string>
) {
  return function Heading({
    children,
    node,
    ...props
  }: ComponentProps<'h1'> & { node?: { position?: { start?: { line?: number } } } }) {
    const text = flattenNodeText(children).trim()
    const sourceLine = node?.position?.start?.line
    const slugFromSource =
      typeof sourceLine === 'number' ? slugBySourceLine.get(sourceLine) : undefined
    const slug = slugFromSource ?? toHeadingSlug(text || tag)
    return createElement(tag, { ...props, id: slug }, children)
  }
}

function createTocParagraphRenderer(tocEntries: TocRenderEntry[], tocEnabled: boolean) {
  return function TocParagraph({
    children,
    className,
    ...props
  }: ComponentProps<'p'> & { children?: ReactNode }) {
    const text = flattenNodeText(children).trim()
    if (!isTocMarkerText(text) || !tocEnabled) {
      return (
        <p className={className} {...props}>
          {children}
        </p>
      )
    }

    return (
      <nav
        className={mergeClassNames('markdown-toc', className)}
        aria-label="Table of contents"
        {...props}
      >
        {tocEntries.length === 0 ? (
          <p className="markdown-toc-empty">No headings found.</p>
        ) : (
          <ul className="markdown-toc-list">
            {tocEntries.map((entry) => (
              <li
                key={`${entry.slug}-${entry.level}`}
                className="markdown-toc-item"
                style={{ paddingLeft: `${entry.depth * 14}px` }}
              >
                <a
                  href={`#${entry.slug}`}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={(event) => handleLocalAnchorNavigation(event, `#${entry.slug}`)}
                >
                  {entry.title}
                </a>
              </li>
            ))}
          </ul>
        )}
      </nav>
    )
  }
}

type MarkdownEnhancementOptions = {
  sourceMarkdown?: string
}

export function createMarkdownEnhancementComponents(options: MarkdownEnhancementOptions = {}) {
  const tocEnabled = typeof options.sourceMarkdown === 'string'
  const headingEntries = options.sourceMarkdown ? collectHeadingEntries(options.sourceMarkdown) : []
  const tocEntries = buildTocRenderEntries(headingEntries)
  const slugBySourceLine = new Map<number, string>(
    headingEntries.map((entry) => [entry.line, entry.slug] as const)
  )
  return {
    a: markdownLinkRenderer,
    blockquote: admonitionBlockquoteRenderer,
    img: markdownImageRenderer,
    p: createTocParagraphRenderer(tocEntries, tocEnabled),
    h1: createHeadingRenderer('h1', slugBySourceLine),
    h2: createHeadingRenderer('h2', slugBySourceLine),
    h3: createHeadingRenderer('h3', slugBySourceLine),
    h4: createHeadingRenderer('h4', slugBySourceLine),
    h5: createHeadingRenderer('h5', slugBySourceLine),
    h6: createHeadingRenderer('h6', slugBySourceLine),
  }
}
