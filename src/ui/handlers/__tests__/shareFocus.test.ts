import { describe, expect, it } from 'vitest'

import { readShareQueryParams } from '../../../core/share'
import { resolveShareFocusOutcome, shareFocusRequestFromQuery } from '../shareFocus'

describe('shareFocusRequestFromQuery', () => {
  it('normalizes empty node ids', () => {
    const request = shareFocusRequestFromQuery(
      readShareQueryParams('?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fa.json&node=%20')
    )
    expect(request.nodeId).toBeNull()
  })
})

describe('resolveShareFocusOutcome', () => {
  const markdown = ['```mermaid', 'flowchart LR', '  A --> B', '```'].join('\n')

  it('warns when the node is missing', () => {
    const outcome = resolveShareFocusOutcome({
      request: {
        nodeId: 'missing',
        block: { kind: 'lang-index', language: 'mermaid', index: 0 },
        theme: null,
        cvd: null,
        embed: false,
      },
      nodeExists: false,
      markdown,
    })
    expect(outcome.nodeFound).toBe(false)
    expect(outcome.warning).toMatch(/node not found/i)
  })

  it('warns when the diagram fence is missing', () => {
    const outcome = resolveShareFocusOutcome({
      request: {
        nodeId: 'n1',
        block: { kind: 'lang-index', language: 'mermaid', index: 3 },
        theme: null,
        cvd: null,
        embed: false,
      },
      nodeExists: true,
      markdown,
    })
    expect(outcome.block).toBeNull()
    expect(outcome.warning).toMatch(/diagram not found/i)
  })

  it('resolves a present mermaid fence', () => {
    const outcome = resolveShareFocusOutcome({
      request: {
        nodeId: 'n1',
        block: { kind: 'lang-index', language: 'mermaid', index: 0 },
        theme: null,
        cvd: null,
        embed: false,
      },
      nodeExists: true,
      markdown,
    })
    expect(outcome.warning).toBeNull()
    expect(outcome.block).toEqual({
      language: 'mermaid',
      index: 0,
      startLine: 1,
      endLine: 4,
    })
  })
})
