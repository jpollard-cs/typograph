import { render, screen } from '@testing-library/react'
import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { describe, expect, it } from 'vitest'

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
})
