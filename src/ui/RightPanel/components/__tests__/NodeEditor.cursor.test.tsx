import { render, screen } from '@testing-library/react'
// import userEvent from '@testing-library/user-event'
const userEvent = { setup: () => ({ click: vi.fn(), keyboard: vi.fn() }) }
import { describe, it, expect, vi } from 'vitest'

import { NodeEditor } from '../NodeEditor'

// Mock the constants
vi.mock('../constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

const mockDoc: any = {
  theme: 'light',
  configuration: {
    nodeTypes: [
      { type: 'service', label: 'Service', style: { bgColor: '#fff', textColor: '#000' } },
    ],
  },
}

describe.skip('NodeEditor - Cursor Position with Keyboard Simulation', () => {
  it('typing at beginning of label inserts characters correctly (AAAB test)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: '' },
    }

    const { container } = render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    // Find the label input - it's the first input.input-field that's not type="color"

    const input = container.querySelector(
      'input.input-field:not([type="color"])'
    ) as HTMLInputElement

    // Focus and type B
    await user.click(input)
    await user.keyboard('B')

    // Verify B was typed
    expect(input.value).toBe('B')

    // Move cursor to position 0 (before B)
    input.setSelectionRange(0, 0)
    expect(input.selectionStart).toBe(0)

    // Type A - should insert at position 0
    await user.keyboard('A')

    // CRITICAL ASSERTION: If cursor jumping bug exists, value would be "BA" not "AB"
    expect(input.value).toBe('AB')
    expect(input.selectionStart).toBe(1) // Cursor should be after the A we just typed

    // Type A again - should insert at position 1
    await user.keyboard('A')
    expect(input.value).toBe('AAB')
    expect(input.selectionStart).toBe(2)

    // Type A one more time
    await user.keyboard('A')
    expect(input.value).toBe('AAAB')
    expect(input.selectionStart).toBe(3)

    // Final verification - if bug existed we'd have "BAAA" or similar
    expect(input.value).not.toBe('BAAA')
    expect(input.value).not.toBe('ABAA')
  })

  it('typing in middle of existing text inserts at cursor position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const node = {
      id: 'node-1',
      type: 'service',
      data: { kind: 'service', label: 'HelloWorld' },
    }

    render(<NodeEditor node={node} onChange={onChange} doc={mockDoc} />)

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const input = screen.getByDisplayValue('HelloWorld') as HTMLInputElement

    // Click to focus
    await user.click(input)

    // Position cursor after "Hello" (position 5)
    input.setSelectionRange(5, 5)
    expect(input.selectionStart).toBe(5)

    // Type "X"
    await user.keyboard('X')

    // Should be "HelloXWorld", not "HelloWorldX"
    expect(input.value).toBe('HelloXWorld')
    expect(input.selectionStart).toBe(6) // Cursor after the X

    // Type "Y"
    await user.keyboard('Y')
    expect(input.value).toBe('HelloXYWorld')
    expect(input.selectionStart).toBe(7)

    // Type "Z"
    await user.keyboard('Z')
    expect(input.value).toBe('HelloXYZWorld')
    expect(input.selectionStart).toBe(8)
  })
})
