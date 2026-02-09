import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { TGraphDoc } from '../../../../core/graphSchema'
import { DescriptionEditor } from '../DescriptionEditor'

// Mock MermaidDiagram to verify props
vi.mock('../../../MermaidDiagram', () => ({
  MermaidDiagram: vi.fn(({ themeVariables, darkMode }) => (
    <div
      data-testid="mermaid-mock"
      data-theme-variables={JSON.stringify(themeVariables)}
      data-dark-mode={String(darkMode)}
    >
      Mermaid Preview
    </div>
  )),
}))

// Mock themeUtils to control return values
vi.mock('../../../core/themeUtils', () => ({
  getMermaidThemeConfig: (theme: string) => {
    if (theme === 'pastel') {
      return {
        theme: 'base',
        darkMode: false,
        themeVariables: {
          primaryColor: '#ffffff', // Expected Pastel White
          actorBkg: '#ffffff',
        },
      }
    }
    return { theme: 'default', darkMode: false, themeVariables: {} }
  },
  INPUT_DEBOUNCE_DELAY: 0,
}))

describe('DescriptionEditor Mermaid Integration', () => {
  const mockDoc: TGraphDoc = {
    kind: 'orchestrator.graph',
    title: 'Test',
    version: '1.0',
    theme: 'pastel', // Target theme
    snapshot: {
      nodes: [],
      edges: [],
    },
    events: [],
    configuration: {
      nodeTypes: [],
    },
  }

  it('passes correct pastel theme variables to MermaidDiagram', () => {
    const mermaidCode = '```mermaid\ngraph TD;\nA-->B;\n```'

    render(<DescriptionEditor value={mermaidCode} onChange={() => {}} doc={mockDoc} />)

    // Find the mock component
    const mock = screen.getByTestId('mermaid-mock')

    // Parse the data attribute
    const variables = JSON.parse(mock.getAttribute('data-theme-variables') || '{}')

    // Assert that the specific Pastel overrides are present
    expect(variables).toEqual(
      expect.objectContaining({
        primaryColor: '#ffffff',
        actorBkg: '#ffffff',
      })
    )

    // Assert darkMode is false for pastel
    expect(mock.getAttribute('data-dark-mode')).toBe('false')
  })
})
