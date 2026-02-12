import { render, screen } from '@testing-library/react'
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it, vi } from 'vitest'

import {
  createMarkdownEnhancementComponents,
  preprocessMarkdownExtensions,
} from '../markdownEnhancements'

describe('preprocessMarkdownExtensions', () => {
  it('converts Docusaurus-style admonitions to alert blockquotes', () => {
    const markdown = [
      'Before',
      ':::note Heads up',
      'Remember to save your work.',
      ':::',
      'After',
    ].join('\n')

    const output = preprocessMarkdownExtensions(markdown)
    expect(output).toContain('> [!NOTE] Heads up')
    expect(output).toContain('>\n> Remember to save your work.')
    expect(output).toContain('> Remember to save your work.')
  })

  it('does not convert admonition markers inside fenced code blocks', () => {
    const markdown = ['```md', ':::note Not real', 'inside code', ':::', '```'].join('\n')

    const output = preprocessMarkdownExtensions(markdown)
    expect(output).toBe(markdown)
  })

  it('leaves unknown admonition kinds unchanged', () => {
    const markdown = [':::custom', 'hello', ':::'].join('\n')
    const output = preprocessMarkdownExtensions(markdown)
    expect(output).toBe(markdown)
  })

  it('renders admonition wrapper from Docusaurus syntax', () => {
    const markdown = [':::note Optional title', 'Content here', ':::'].join('\n')
    const processed = preprocessMarkdownExtensions(markdown)

    const { container } = render(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          components: createMarkdownEnhancementComponents(),
        },
        processed
      )
    )

    const admonition = container.querySelector('.admonition.admonition-note')
    expect(admonition).not.toBeNull()
    expect(screen.getByText('Optional title')).toBeInTheDocument()
    expect(screen.getByText('Content here')).toBeInTheDocument()
  })

  it('renders native GitHub alert syntax with multi-line quoted body', () => {
    const markdown = ['> [!NOTE]', '> First line', '> Second line', '> Third line'].join('\n')

    const { container } = render(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          components: createMarkdownEnhancementComponents(),
        },
        markdown
      )
    )

    const admonition = container.querySelector('.admonition.admonition-note')
    expect(admonition).not.toBeNull()
    expect(screen.getByText('NOTE')).toBeInTheDocument()
    expect(admonition).toHaveTextContent('First line')
    expect(admonition).toHaveTextContent('Second line')
    expect(admonition).toHaveTextContent('Third line')
  })

  it('renders native GitHub alert syntax when marker paragraph contains multiple lines', () => {
    const markdown = ['> [!TIP]', '> First line', '> Still same paragraph'].join('\n')

    const { container } = render(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          components: createMarkdownEnhancementComponents(),
        },
        markdown
      )
    )

    const admonition = container.querySelector('.admonition.admonition-tip')
    expect(admonition).not.toBeNull()
    expect(screen.getByText('TIP')).toBeInTheDocument()
    expect(admonition).toHaveTextContent('First line')
    expect(admonition).toHaveTextContent('Still same paragraph')
  })

  it('converts :::details blocks into expandable details sections', () => {
    const markdown = [':::details Expand me', 'Hidden content', ':::'].join('\n')
    const processed = preprocessMarkdownExtensions(markdown)

    const { container } = render(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          components: createMarkdownEnhancementComponents(),
        },
        processed
      )
    )

    const details = container.querySelector('details.markdown-details')
    expect(details).not.toBeNull()
    expect(details?.querySelector('.markdown-details-summary')).not.toBeNull()
    expect(details?.querySelector('.markdown-details-chevron')).not.toBeNull()
    expect(details?.querySelector('.markdown-details-state .is-closed')?.textContent).toBe(
      'Collapsed'
    )
    expect(details?.querySelector('.markdown-details-state .is-open')?.textContent).toBe('Expanded')
    expect(screen.getByText('Expand me')).toBeInTheDocument()
    expect(screen.getByText('Hidden content')).toBeInTheDocument()
  })

  it('renders [TOC] marker as a generated table of contents with stable heading anchors', () => {
    const markdown = ['# Title', '', '[TOC]', '', '## Context', '', '## Decision'].join('\n')
    const processed = preprocessMarkdownExtensions(markdown)

    expect(processed).toContain('[TOC]')

    const { container } = render(
      React.createElement('div', { className: 'description-preview-pane' }, [
        React.createElement(
          ReactMarkdown,
          {
            key: 'markdown',
            remarkPlugins: [remarkGfm],
            components: createMarkdownEnhancementComponents({ sourceMarkdown: markdown }),
          },
          processed
        ),
      ])
    )

    const toc = container.querySelector('.markdown-toc')
    expect(toc).not.toBeNull()
    expect(screen.queryByText('[TOC]')).toBeNull()

    const scrollToSpy = vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(() => {})
    const scrollIntoViewSpy = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => {})
    const contextLink = screen.getByRole('link', { name: 'Context' })
    contextLink.click()
    expect(scrollToSpy.mock.calls.length + scrollIntoViewSpy.mock.calls.length).toBeGreaterThan(0)
    scrollToSpy.mockRestore()
    scrollIntoViewSpy.mockRestore()

    const contextHeading = container.querySelector('#context')
    const decisionHeading = container.querySelector('#decision')
    expect(contextHeading).not.toBeNull()
    expect(decisionHeading).not.toBeNull()
    expect(contextLink).toHaveAttribute('href', '#context')
  })

  it('preserves source line positions when [TOC] marker is present', () => {
    const markdown = ['# Title', '', '[TOC]', '', '## Context', 'Body', '', '## Decision'].join(
      '\n'
    )
    const processed = preprocessMarkdownExtensions(markdown)

    const inputLines = markdown.split('\n')
    const outputLines = processed.split('\n')
    expect(outputLines.length).toBe(inputLines.length)
    expect(outputLines[2]).toBe('[TOC]')
    expect(outputLines[4]).toBe('## Context')
    expect(outputLines[7]).toBe('## Decision')
  })

  it('keeps [TOC] literal when source markdown is not provided to component renderer', () => {
    const markdown = ['# Title', '', '[TOC]', '', '## Context'].join('\n')
    const processed = preprocessMarkdownExtensions(markdown)

    render(
      React.createElement(
        ReactMarkdown,
        {
          remarkPlugins: [remarkGfm],
          components: createMarkdownEnhancementComponents(),
        },
        processed
      )
    )

    expect(screen.getByText('[TOC]')).toBeInTheDocument()
  })
})
