import { render, screen, fireEvent } from '@testing-library/react'
import { vi } from 'vitest'

import { GroupModeBanner } from '../GroupModeBanner'
import { LineageModeBanner } from '../LineageModeBanner'
import { LinkModeBanner } from '../LinkModeBanner'
import { PostGroupBanner } from '../PostGroupBanner'

describe('LinkModeBanner', () => {
  it('renders with initial prompt when no node selected', () => {
    const onExit = vi.fn()
    render(<LinkModeBanner linkModeFirstNode={null} onExit={onExit} />)

    expect(screen.getByText('Link Mode - Tap 2 nodes')).toBeInTheDocument()
  })

  it('renders with progress prompt when first node selected', () => {
    const onExit = vi.fn()
    render(<LinkModeBanner linkModeFirstNode="node-123" onExit={onExit} />)

    expect(screen.getByText('1/2 - Tap target node')).toBeInTheDocument()
  })

  it('calls onExit when badge is clicked', () => {
    const onExit = vi.fn()
    render(<LinkModeBanner linkModeFirstNode={null} onExit={onExit} />)

    fireEvent.click(screen.getByTitle('Tap to exit link mode'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })
})

describe('GroupModeBanner', () => {
  it('renders prompt to select more nodes when count < 2', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={0} onCancel={onCancel} onConfirm={onConfirm} />)

    expect(screen.getByText('Group Mode - Select 2 more')).toBeInTheDocument()
  })

  it('renders prompt for 1 more node when count is 1', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={1} onCancel={onCancel} onConfirm={onConfirm} />)

    expect(screen.getByText('Group Mode - Select 1 more')).toBeInTheDocument()
  })

  it('renders selected count and confirm button when count >= 2', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={3} onCancel={onCancel} onConfirm={onConfirm} />)

    expect(screen.getByText('3 selected')).toBeInTheDocument()
    expect(screen.getByText('✓ Create Group')).toBeInTheDocument()
  })

  it('hides confirm button when count < 2', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={1} onCancel={onCancel} onConfirm={onConfirm} />)

    expect(screen.queryByText('✓ Create Group')).not.toBeInTheDocument()
  })

  it('calls onCancel when badge is clicked', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={2} onCancel={onCancel} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByTitle('Tap to exit group mode'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('calls onConfirm when confirm button is clicked', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<GroupModeBanner groupModeNodesCount={2} onCancel={onCancel} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByText('✓ Create Group'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})

describe('PostGroupBanner', () => {
  it('renders the group created message', () => {
    const onApplyLayout = vi.fn()
    const onDismiss = vi.fn()
    render(<PostGroupBanner onApplyLayout={onApplyLayout} onDismiss={onDismiss} />)

    expect(screen.getByText('Group created')).toBeInTheDocument()
    expect(screen.getByText('Apply Layout')).toBeInTheDocument()
  })

  it('calls onApplyLayout and onDismiss when Apply Layout is clicked', () => {
    const onApplyLayout = vi.fn()
    const onDismiss = vi.fn()
    render(<PostGroupBanner onApplyLayout={onApplyLayout} onDismiss={onDismiss} />)

    fireEvent.click(screen.getByText('Apply Layout'))
    expect(onApplyLayout).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('calls only onDismiss when close button is clicked', () => {
    const onApplyLayout = vi.fn()
    const onDismiss = vi.fn()
    render(<PostGroupBanner onApplyLayout={onApplyLayout} onDismiss={onDismiss} />)

    fireEvent.click(screen.getByText('✕'))
    expect(onDismiss).toHaveBeenCalledTimes(1)
    expect(onApplyLayout).not.toHaveBeenCalled()
  })
})

describe('LineageModeBanner', () => {
  it('renders with upstream direction', () => {
    const onExit = vi.fn()
    render(<LineageModeBanner nodeId="node-1" direction="upstream" onExit={onExit} />)

    expect(screen.getByText(/Upstream of/)).toBeInTheDocument()
  })

  it('renders with downstream direction', () => {
    const onExit = vi.fn()
    render(<LineageModeBanner nodeId="node-1" direction="downstream" onExit={onExit} />)

    expect(screen.getByText(/Downstream of/)).toBeInTheDocument()
  })

  it('displays node label when provided', () => {
    const onExit = vi.fn()
    render(
      <LineageModeBanner nodeId="node-1" direction="upstream" nodeLabel="My Node" onExit={onExit} />
    )

    expect(screen.getByText('My Node')).toBeInTheDocument()
  })

  it('falls back to nodeId when label not provided', () => {
    const onExit = vi.fn()
    render(<LineageModeBanner nodeId="node-123" direction="upstream" onExit={onExit} />)

    expect(screen.getByText('node-123')).toBeInTheDocument()
  })

  it('calls onExit when exit button is clicked', () => {
    const onExit = vi.fn()
    render(<LineageModeBanner nodeId="node-1" direction="upstream" onExit={onExit} />)

    fireEvent.click(screen.getByText('Exit'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('calls onExit when badge is clicked', () => {
    const onExit = vi.fn()
    render(<LineageModeBanner nodeId="node-1" direction="upstream" onExit={onExit} />)

    fireEvent.click(screen.getByTitle('Click to exit lineage view'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })
})
