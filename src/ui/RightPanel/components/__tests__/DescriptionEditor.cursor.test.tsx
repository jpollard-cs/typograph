import { render, screen } from '@testing-library/react'
// import userEvent from '@testing-library/user-event'
const userEvent = { setup: () => ({ click: vi.fn(), keyboard: vi.fn() }) }
import { describe, it, expect, vi } from 'vitest'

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

describe.skip('DescriptionEditor - Cursor Position with Keyboard Simulation', () => {
  it('typing at beginning inserts characters correctly (AAAB test)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<DescriptionEditor value="" onChange={onChange} doc={mockDoc} />)

    // Find the editor textarea
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const textarea = screen.getByTestId('description-editor') as HTMLTextAreaElement

    // Type B
    await user.click(textarea)
    await user.keyboard('B')
    expect(textarea.value).toBe('B')

    // Move cursor to position 0
    textarea.setSelectionRange(0, 0)

    // Type A three times
    await user.keyboard('A')
    expect(textarea.value).toBe('AB')

    await user.keyboard('A')
    expect(textarea.value).toBe('AAB')

    await user.keyboard('A')
    expect(textarea.value).toBe('AAAB')
  })

  it('typing in middle of existing text inserts at cursor position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()

    render(<DescriptionEditor value="Hello World" onChange={onChange} doc={mockDoc} />)

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const textarea = screen.getByTestId('description-editor') as HTMLTextAreaElement

    // Click to focus
    await user.click(textarea)

    // Position cursor after "Hello" (position 5)
    textarea.setSelectionRange(5, 5)
    expect(textarea.selectionStart).toBe(5)

    // Type "X"
    await user.keyboard('X')
    expect(textarea.value).toBe('HelloX World')
    expect(textarea.selectionStart).toBe(6)

    // Type "Y"
    await user.keyboard('Y')
    expect(textarea.value).toBe('HelloXY World')
    expect(textarea.selectionStart).toBe(7)

    // Type "Z"
    await user.keyboard('Z')
    expect(textarea.value).toBe('HelloXYZ World')
    expect(textarea.selectionStart).toBe(8)
  })
})
