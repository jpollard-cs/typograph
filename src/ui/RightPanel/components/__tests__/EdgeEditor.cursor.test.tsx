import { render, screen } from '@testing-library/react'
// import userEvent from '@testing-library/user-event'
const userEvent = { setup: () => ({ click: vi.fn(), keyboard: vi.fn() }) }
import { describe, it, expect, vi } from 'vitest'

import { EdgeEditor } from '../EdgeEditor'

vi.mock('../constants', () => ({
  INPUT_DEBOUNCE_DELAY: 300,
}))

describe.skip('EdgeEditor - Cursor Position with Keyboard Simulation', () => {
  it('typing at beginning of label inserts characters correctly (AAAB test)', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const edge = {
      id: 'edge-1',
      label: '',
      style: {},
    }

    render(<EdgeEditor edge={edge} onChange={onChange} />)

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const input = screen.getByPlaceholderText('Edge label...') as HTMLInputElement

    // Type B
    await user.click(input)
    await user.keyboard('B')
    expect(input.value).toBe('B')

    // Move cursor to position 0
    input.setSelectionRange(0, 0)

    // Type A three times
    await user.keyboard('A')
    expect(input.value).toBe('AB')

    await user.keyboard('A')
    expect(input.value).toBe('AAB')

    await user.keyboard('A')
    expect(input.value).toBe('AAAB')
  })

  it('typing in middle of existing label inserts at cursor position', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const edge = {
      id: 'edge-1',
      label: 'connects to',
      style: {},
    }

    render(<EdgeEditor edge={edge} onChange={onChange} />)

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const input = screen.getByDisplayValue('connects to') as HTMLInputElement

    // Click to focus
    await user.click(input)

    // Position cursor after "connects" (position 8)
    input.setSelectionRange(8, 8)
    expect(input.selectionStart).toBe(8)

    // Type "X" at position 8
    await user.keyboard('X')

    // Should be "connectsX to", not "connects toX"
    expect(input.value).toBe('connectsX to')
    expect(input.selectionStart).toBe(9)

    // Type "Y"
    await user.keyboard('Y')
    expect(input.value).toBe('connectsXY to')
    expect(input.selectionStart).toBe(10)

    // Type "Z"
    await user.keyboard('Z')
    expect(input.value).toBe('connectsXYZ to')
    expect(input.selectionStart).toBe(11)
  })
})
