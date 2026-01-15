import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { DescriptionEditor } from '../DescriptionEditor'

// Mock dependencies
vi.mock('prismjs', () => ({
  highlight: (code: string) => code,
  languages: { markdown: {} },
}))
vi.mock('prismjs/components/prism-markdown', () => ({}))
vi.mock('prismjs/components/prism-mermaid', () => ({}))
vi.mock('prismjs/themes/prism.css', () => ({}))
vi.mock('../../../MermaidDiagram', () => ({
  MermaidDiagram: () => null,
}))

// Mock the code editor to expose textarea for cursor testing
vi.mock('react-simple-code-editor', () => ({
  default: ({ value, onValueChange, ...props }: any) => (
    <textarea
      data-testid="description-editor"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      {...props}
    />
  ),
}))

const mockDoc: any = {
  theme: 'light',
  configuration: { appearance: { mermaidTheme: 'default' } },
}

describe('DescriptionEditor - Cursor Position', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('maintains cursor position when typing in the middle of description', () => {
    const onChange = vi.fn()
    render(<DescriptionEditor value="Hello World" onChange={onChange} doc={mockDoc} />)

    const textarea = screen.getByTestId('description-editor') as HTMLTextAreaElement

    // Position cursor after "Hello" (position 5)
    textarea.focus()
    textarea.setSelectionRange(5, 5)

    // Type "X"
    fireEvent.change(textarea, { target: { value: 'HelloX World' } })
    textarea.setSelectionRange(6, 6)

    expect(textarea.value).toBe('HelloX World')

    // Fast-forward past debounce
    vi.advanceTimersByTime(300)

    // Cursor should stay at position 6
    expect(textarea.selectionStart).toBe(6)
  })

  it('preserves local value when prop updates during editing', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <DescriptionEditor value="Initial" onChange={onChange} doc={mockDoc} />
    )

    const textarea = screen.getByTestId('description-editor') as HTMLTextAreaElement

    // Start typing
    textarea.focus()
    textarea.setSelectionRange(3, 3)
    fireEvent.change(textarea, { target: { value: 'IniXtial' } })
    textarea.setSelectionRange(4, 4)

    // Parent re-renders with old value
    rerender(<DescriptionEditor value="Initial" onChange={onChange} doc={mockDoc} />)

    // Should preserve local value
    expect(textarea.value).toBe('IniXtial')
    expect(textarea.selectionStart).toBe(4)

    // After debounce, editing is done
    vi.advanceTimersByTime(300)

    // Now a prop update SHOULD take effect
    rerender(<DescriptionEditor value="NewValue" onChange={onChange} doc={mockDoc} />)
    expect(textarea.value).toBe('NewValue')
  })
})
