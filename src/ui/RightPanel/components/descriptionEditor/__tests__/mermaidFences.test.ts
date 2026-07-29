import { describe, expect, it } from 'vitest'

import {
  findActiveTopLevelMermaidBlock,
  findTopLevelFences,
  findTopLevelMermaidBlocks,
  hasTopLevelMermaidFence,
} from '../mermaidFences'

describe('mermaid fence detection', () => {
  it('detects a top-level mermaid fence', () => {
    const text = ['```mermaid', 'graph TD', 'A-->B', '```'].join('\n')
    expect(hasTopLevelMermaidFence(text)).toBe(true)
    expect(findTopLevelMermaidBlocks(text)).toEqual([
      {
        key: 'inline-11',
        code: 'graph TD\nA-->B',
        contentStartLine: 2,
      },
    ])
  })

  it('ignores ```mermaid nested inside another fence', () => {
    const text = ['```markdown', 'Example:', '```mermaid', 'graph TD', 'A-->B', '```', '```'].join(
      '\n'
    )

    expect(hasTopLevelMermaidFence(text)).toBe(false)
    expect(findTopLevelMermaidBlocks(text)).toEqual([])
    expect(findTopLevelFences(text)).toHaveLength(1)
    expect(findTopLevelFences(text)[0].language).toBe('markdown')
    expect(findTopLevelFences(text)[0].content).toContain('```mermaid')
  })

  it('ignores mermaid-looking content inside a json fence', () => {
    const text = [
      '```json',
      '{',
      '  "mermaidTheme": "default",',
      '  "note": "```mermaid"',
      '}',
      '```',
    ].join('\n')

    expect(hasTopLevelMermaidFence(text)).toBe(false)
  })

  it('still finds a real mermaid fence after another fence', () => {
    const text = [
      '```json',
      '{ "a": 1 }',
      '```',
      '',
      '```mermaid',
      'graph LR',
      'A-->B',
      '```',
    ].join('\n')

    expect(hasTopLevelMermaidFence(text)).toBe(true)
    const active = findActiveTopLevelMermaidBlock(text, 0)
    expect(active?.code).toContain('graph LR')
  })

  it('prefers the mermaid fence under the caret', () => {
    const text = [
      '```mermaid',
      'graph TD',
      'A-->B',
      '```',
      '',
      '```mermaid',
      'graph LR',
      'C-->D',
      '```',
    ].join('\n')
    const secondOpen = text.indexOf('```mermaid', 1)
    const active = findActiveTopLevelMermaidBlock(text, secondOpen + 5)
    expect(active?.code).toContain('graph LR')
  })
})
