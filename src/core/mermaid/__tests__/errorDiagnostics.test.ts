import { describe, expect, it } from 'vitest'

import { buildMermaidErrorDiagnostic } from '../errorDiagnostics'

describe('buildMermaidErrorDiagnostic', () => {
  it('returns a concise source-oriented diagnostic while preserving parser details', () => {
    const diagnostic = buildMermaidErrorDiagnostic(
      "Parse error on line 3: Expecting 'SQE', 'PE', 'TAGEND', 'TEXT', 'PIPE', got 'STR'",
      'flowchart LR\nA[broken\nB --> C'
    )

    expect(diagnostic).toMatchObject({
      actualToken: 'STR',
      code: 'parse-unexpected-token',
      expectedTokens: [
        'closing bracket (])',
        'closing parenthesis ())',
        'closing angle bracket (>)',
        'text',
        'pipe (|)',
      ],
      line: 3,
      message:
        'Mermaid found syntax it could not parse in this block. Check the reported line and token details.',
      sourceExcerpt: '  2 | A[broken\n> 3 | B --> C',
    })
    expect(diagnostic.rawMessage).toContain("got 'STR'")
  })
})
