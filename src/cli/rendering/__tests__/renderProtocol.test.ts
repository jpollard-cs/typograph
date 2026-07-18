import { describe, expect, it } from 'vitest'

import { parseMermaidBrowserRenderFailure, parseMermaidRenderJob } from '../renderProtocol'

const diagnostic = {
  code: 'parse-unexpected-token',
  column: 8,
  expectedTokens: ['closing bracket (])'],
  hint: 'Close the node label.',
  i18n: {
    hintKey: 'hint',
    locale: 'en',
    messageKey: 'message',
    params: { column: 8, line: 2 },
    titleKey: 'title',
  },
  line: 2,
  message: 'Mermaid found invalid syntax.',
  rawMessage: 'Parse error on line 2',
  sourceExcerpt: '> 2 | A[broken',
  title: 'Unexpected Mermaid token',
} as const

describe('Mermaid render protocol', () => {
  it('accepts bounded render jobs and reconstructs diagnostics', () => {
    expect(
      parseMermaidRenderJob({
        background: '#ffffff',
        scale: 2,
        source: 'flowchart LR\nA --> B',
        theme: 'neutral',
      })
    ).toEqual({
      background: '#ffffff',
      scale: 2,
      source: 'flowchart LR\nA --> B',
      theme: 'neutral',
    })
    expect(
      parseMermaidBrowserRenderFailure({
        code: 'mermaid-invalid',
        diagnostic,
        message: diagnostic.message,
      })
    ).toEqual({ code: 'mermaid-invalid', diagnostic, message: diagnostic.message })
  })

  it('rejects invalid job values and malformed optional diagnostic fields', () => {
    expect(
      parseMermaidRenderJob({
        background: 'red',
        scale: 0,
        source: '',
        theme: 'unknown',
      })
    ).toBeNull()
    expect(
      parseMermaidBrowserRenderFailure({
        code: 'mermaid-invalid',
        diagnostic: { ...diagnostic, line: '2' },
        message: diagnostic.message,
      })
    ).toBeNull()
    expect(
      parseMermaidBrowserRenderFailure({
        code: 'mermaid-invalid',
        diagnostic: { ...diagnostic, expectedTokens: Array.from({ length: 65 }, () => 'token') },
        message: diagnostic.message,
      })
    ).toBeNull()
  })
})
