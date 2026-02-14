import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvancedSettingsModal } from '../AdvancedSettingsModal'

describe('AdvancedSettingsModal', () => {
  let originalMatchMedia: typeof window.matchMedia | undefined

  beforeEach(() => {
    originalMatchMedia = window.matchMedia
  })

  afterEach(() => {
    if (originalMatchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: originalMatchMedia,
      })
    } else {
      Reflect.deleteProperty(window, 'matchMedia')
    }
    vi.restoreAllMocks()
  })

  const setMatchMedia = (matches: boolean) => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches,
        media: '(max-width: 768px)',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  }

  it('renders tabbed groups and switches panels', () => {
    render(
      <AdvancedSettingsModal
        preventBrowserZoom={true}
        onPreventBrowserZoomChange={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const viewSettingsTab = screen.getByRole('tab', { name: 'View Settings' })
    const accessibilityTab = screen.getByRole('tab', { name: 'Accessibility' })

    expect(viewSettingsTab).toHaveAttribute('aria-selected', 'false')
    expect(accessibilityTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Keep zoom interactions in-app/i)).toBeInTheDocument()

    fireEvent.click(viewSettingsTab)

    expect(viewSettingsTab).toHaveAttribute('aria-selected', 'true')
    expect(accessibilityTab).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('heading', { name: 'View Settings' })).toBeInTheDocument()
  })

  it('opens to the requested initial tab', () => {
    render(
      <AdvancedSettingsModal
        preventBrowserZoom={true}
        onPreventBrowserZoomChange={vi.fn()}
        onClose={vi.fn()}
        initialTab="view"
      />
    )

    expect(screen.getByRole('tab', { name: 'View Settings' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  })

  it('calls onPreventBrowserZoomChange when checkbox is toggled', () => {
    const onPreventBrowserZoomChange = vi.fn()
    render(
      <AdvancedSettingsModal
        preventBrowserZoom={true}
        onPreventBrowserZoomChange={onPreventBrowserZoomChange}
        onClose={vi.fn()}
      />
    )

    const checkbox = screen.getByRole('checkbox')
    fireEvent.click(checkbox)

    expect(onPreventBrowserZoomChange).toHaveBeenCalledWith(false)
  })

  it('uses a mobile-native tab select on small viewports', () => {
    setMatchMedia(true)

    render(
      <AdvancedSettingsModal
        preventBrowserZoom={true}
        onPreventBrowserZoomChange={vi.fn()}
        onClose={vi.fn()}
      />
    )

    const selector = screen.getByLabelText('Section')
    expect(selector).toBeInTheDocument()
    expect(selector.tagName).toBe('SELECT')

    fireEvent.change(selector, { target: { value: 'view' } })
    expect(screen.getByRole('heading', { name: 'View Settings' })).toBeInTheDocument()
  })
})
