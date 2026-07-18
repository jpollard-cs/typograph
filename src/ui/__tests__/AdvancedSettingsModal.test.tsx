import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvancedSettingsModal } from '../AdvancedSettingsModal'

describe('AdvancedSettingsModal', () => {
  let originalMatchMedia: typeof window.matchMedia | undefined
  const defaultProps = {
    preventBrowserZoom: true,
    onPreventBrowserZoomChange: vi.fn(),
    reduceMotion: false,
    onReduceMotionChange: vi.fn(),
    highContrast: false,
    onHighContrastChange: vi.fn(),
    colorVisionMode: 'default' as const,
    onColorVisionModeChange: vi.fn(),
    onClose: vi.fn(),
  }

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
    render(<AdvancedSettingsModal {...defaultProps} />)

    const viewSettingsTab = screen.getByRole('tab', { name: 'View Settings' })
    const accessibilityTab = screen.getByRole('tab', { name: 'Accessibility' })

    expect(viewSettingsTab).toHaveAttribute('aria-selected', 'false')
    expect(accessibilityTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Reduce motion/i)).toBeInTheDocument()

    fireEvent.click(viewSettingsTab)

    expect(viewSettingsTab).toHaveAttribute('aria-selected', 'true')
    expect(accessibilityTab).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('heading', { name: 'View Settings' })).toBeInTheDocument()
    expect(screen.getByText(/Keep zoom interactions in-app/i)).toBeInTheDocument()
  })

  it('opens to the requested initial tab', () => {
    render(<AdvancedSettingsModal {...defaultProps} initialTab="view" />)

    expect(screen.getByRole('tab', { name: 'View Settings' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  })

  it('calls onPreventBrowserZoomChange when checkbox is toggled', () => {
    const onPreventBrowserZoomChange = vi.fn()
    render(
      <AdvancedSettingsModal
        {...defaultProps}
        onPreventBrowserZoomChange={onPreventBrowserZoomChange}
        initialTab="view"
      />
    )

    const checkbox = screen.getByRole('checkbox', { name: /Keep zoom interactions in-app/i })
    fireEvent.click(checkbox)

    expect(onPreventBrowserZoomChange).toHaveBeenCalledWith(false)
  })

  it('updates accessibility preferences through explicit controls', () => {
    const onReduceMotionChange = vi.fn()
    const onHighContrastChange = vi.fn()
    const onColorVisionModeChange = vi.fn()
    render(
      <AdvancedSettingsModal
        {...defaultProps}
        onReduceMotionChange={onReduceMotionChange}
        onHighContrastChange={onHighContrastChange}
        onColorVisionModeChange={onColorVisionModeChange}
      />
    )

    fireEvent.click(screen.getByRole('checkbox', { name: /Reduce motion/i }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Increase contrast/i }))
    fireEvent.change(screen.getByLabelText('Node color separation'), {
      target: { value: 'red-green' },
    })

    expect(onReduceMotionChange).toHaveBeenCalledWith(true)
    expect(onHighContrastChange).toHaveBeenCalledWith(true)
    expect(onColorVisionModeChange).toHaveBeenCalledWith('red-green')
  })

  it('uses a mobile-native tab select on small viewports', () => {
    setMatchMedia(true)

    render(<AdvancedSettingsModal {...defaultProps} />)

    const selector = screen.getByLabelText('Section')
    expect(selector).toBeInTheDocument()
    expect(selector.tagName).toBe('SELECT')

    fireEvent.change(selector, { target: { value: 'view' } })
    expect(screen.getByRole('heading', { name: 'View Settings' })).toBeInTheDocument()
  })
})
