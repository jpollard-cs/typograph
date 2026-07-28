import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CopyVisualizationShareLinkButton } from '../CopyVisualizationShareLinkButton'
import { VisualizationShareProvider } from '../VisualizationShareContext'

describe('CopyVisualizationShareLinkButton', () => {
  it('opens viz share modal when node and block resolve', () => {
    const openVisualizationShareModal = vi.fn()
    const openShareCopyModal = vi.fn()

    render(
      <VisualizationShareProvider
        selectedNodeId="node-a"
        openVisualizationShareModal={openVisualizationShareModal}
        openShareCopyModal={openShareCopyModal}
      >
        <CopyVisualizationShareLinkButton
          className="share-btn"
          block="typograph-chart:0"
          visualizationLabel="Trend"
        />
      </VisualizationShareProvider>
    )

    fireEvent.click(screen.getByRole('button'))

    expect(openVisualizationShareModal).toHaveBeenCalledWith({
      nodeId: 'node-a',
      block: 'typograph-chart:0',
      label: 'Trend',
    })
    expect(openShareCopyModal).not.toHaveBeenCalled()
  })

  it('still opens share modal when block cannot be resolved (never silent no-op)', () => {
    const openVisualizationShareModal = vi.fn()
    const openShareCopyModal = vi.fn()

    render(
      <VisualizationShareProvider
        selectedNodeId="node-a"
        openVisualizationShareModal={openVisualizationShareModal}
        openShareCopyModal={openShareCopyModal}
      >
        <CopyVisualizationShareLinkButton className="share-btn" block={null} />
      </VisualizationShareProvider>
    )

    fireEvent.click(screen.getByRole('button'))

    expect(openVisualizationShareModal).not.toHaveBeenCalled()
    expect(openShareCopyModal).toHaveBeenCalledTimes(1)
  })

  it('still opens share modal when no node is selected', () => {
    const openVisualizationShareModal = vi.fn()
    const openShareCopyModal = vi.fn()

    render(
      <VisualizationShareProvider
        selectedNodeId={null}
        openVisualizationShareModal={openVisualizationShareModal}
        openShareCopyModal={openShareCopyModal}
      >
        <CopyVisualizationShareLinkButton className="share-btn" block="mermaid:0" />
      </VisualizationShareProvider>
    )

    fireEvent.click(screen.getByRole('button'))

    expect(openVisualizationShareModal).not.toHaveBeenCalled()
    expect(openShareCopyModal).toHaveBeenCalledTimes(1)
  })
})
