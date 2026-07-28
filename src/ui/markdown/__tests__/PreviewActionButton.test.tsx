import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { PreviewActionButton } from '../PreviewActionButton'

describe('PreviewActionButton', () => {
  it('declines focus so the editor behind the preview keeps it', () => {
    // Letting the button focus blurs the editor, and the re-render that follows replaces the button
    // between mousedown and mouseup, so the click never lands.
    render(<PreviewActionButton className="x" label="Do the thing" onActivate={() => {}} />)

    const mouseDown = fireEvent.mouseDown(screen.getByRole('button'))
    expect(mouseDown).toBe(false)
  })

  it('activates on click without letting the event escape the preview', () => {
    const onActivate = vi.fn()
    const onParentClick = vi.fn()

    render(
      <div onClick={onParentClick}>
        <PreviewActionButton className="x" label="Do the thing" onActivate={onActivate} />
      </div>
    )

    fireEvent.click(screen.getByRole('button'))
    expect(onActivate).toHaveBeenCalledTimes(1)
    // Preview blocks carry their own click handlers for scroll sync; the action must not trigger
    // them as well.
    expect(onParentClick).not.toHaveBeenCalled()
  })

  it('cannot be activated twice while its action is in flight', () => {
    const onActivate = vi.fn()
    render(
      <PreviewActionButton className="x" label="Do the thing" isPending onActivate={onActivate} />
    )

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toBeDisabled()
    expect(onActivate).not.toHaveBeenCalled()
  })

  it('shows the pending label only while pending', () => {
    const { rerender } = render(
      <PreviewActionButton
        className="x"
        label="Format"
        pendingLabel="Formatting…"
        onActivate={() => {}}
      />
    )
    expect(screen.getByRole('button')).toHaveTextContent('Format')

    rerender(
      <PreviewActionButton
        className="x"
        label="Format"
        pendingLabel="Formatting…"
        isPending
        onActivate={() => {}}
      />
    )
    expect(screen.getByRole('button')).toHaveTextContent('Formatting…')
  })

  it('labels itself for assistive technology', () => {
    render(
      <PreviewActionButton className="x" label="Format json code block" onActivate={() => {}}>
        Format
      </PreviewActionButton>
    )

    expect(screen.getByRole('button', { name: 'Format json code block' })).toBeInTheDocument()
  })

  it('can override hover title independently of the accessible name', () => {
    render(
      <PreviewActionButton
        className="x"
        label="Download chart as PNG"
        title="Downloads PNG including legend, and the data table if expanded"
        onActivate={() => {}}
      >
        Download PNG
      </PreviewActionButton>
    )

    const button = screen.getByRole('button', { name: 'Download chart as PNG' })
    expect(button).toHaveAttribute(
      'title',
      'Downloads PNG including legend, and the data table if expanded'
    )
  })
})
