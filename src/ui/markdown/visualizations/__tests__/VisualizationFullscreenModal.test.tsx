import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  VisualizationFullscreenModal,
  VIZ_FULLSCREEN_BODY_ATTR,
} from '../VisualizationFullscreenModal'

describe('VisualizationFullscreenModal', () => {
  it('renders shared chrome and closes from the Close button', () => {
    const onClose = vi.fn()
    render(
      <VisualizationFullscreenModal
        open
        title="Mermaid Preview"
        ariaLabel="Mermaid fullscreen preview"
        subtitle="Frozen snapshot"
        onClose={onClose}
        headerActions={<button type="button">Refresh Snapshot</button>}
      >
        <div>diagram body</div>
      </VisualizationFullscreenModal>
    )

    const dialog = screen.getByRole('dialog', { name: 'Mermaid fullscreen preview' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Mermaid Preview')).toBeInTheDocument()
    expect(screen.getByText('Frozen snapshot')).toBeInTheDocument()
    expect(screen.getByText('diagram body')).toBeInTheDocument()
    expect(document.body.getAttribute(VIZ_FULLSCREEN_BODY_ATTR)).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on Escape', () => {
    const onClose = vi.fn()
    render(
      <VisualizationFullscreenModal
        open
        title="Chart Preview"
        ariaLabel="Chart fullscreen preview"
        onClose={onClose}
      >
        <div>chart</div>
      </VisualizationFullscreenModal>
    )

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('defers Escape while ShareUrlModal overlay is open', () => {
    const onClose = vi.fn()
    const shareOverlay = document.createElement('div')
    shareOverlay.className = 'share-url-modal-overlay'
    document.body.appendChild(shareOverlay)

    render(
      <VisualizationFullscreenModal
        open
        title="Chart Preview"
        ariaLabel="Chart fullscreen preview"
        onClose={onClose}
      >
        <div>chart</div>
      </VisualizationFullscreenModal>
    )

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    shareOverlay.remove()
  })
})
