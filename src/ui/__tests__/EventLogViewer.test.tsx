import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EventLogViewer } from '../EventLogViewer'

import type { GraphDomainEvent } from '../../modules/diagram/domain/events/GraphDomainEvent'

describe('EventLogViewer', () => {
  const sampleEvents: GraphDomainEvent[] = [
    {
      type: 'NodeAdded',
      timestamp: Date.now(),
      nodeId: 'n1',
      payload: { id: 'n1', label: 'Node 1' },
    } as unknown as GraphDomainEvent,
  ]
  const sampleEventsWithHistory: GraphDomainEvent[] = [
    {
      type: 'NodeAdded',
      timestamp: Date.now(),
      nodeId: 'n1',
      payload: { id: 'n1', label: 'Node 1' },
    } as unknown as GraphDomainEvent,
    {
      type: 'NodeUpdated',
      timestamp: Date.now() + 1000,
      nodeId: 'n1',
      payload: { id: 'n1', label: 'Node 1 updated' },
    } as unknown as GraphDomainEvent,
  ]

  it('renders a visible close control and calls onClose', () => {
    const onClose = vi.fn()

    render(
      <EventLogViewer
        events={sampleEvents}
        onClose={onClose}
        onRestore={vi.fn()}
        currentIndex={0}
      />
    )

    const closeButtons = screen.getAllByRole('button', { name: /close event log/i })
    expect(closeButtons.length).toBeGreaterThan(0)
    fireEvent.click(closeButtons[0])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes when tapping the backdrop outside the modal', () => {
    const onClose = vi.fn()

    const { container } = render(
      <EventLogViewer
        events={sampleEvents}
        onClose={onClose}
        onRestore={vi.fn()}
        currentIndex={0}
      />
    )

    const overlay = container.querySelector('.event-log-overlay')
    expect(overlay).not.toBeNull()

    if (!overlay) throw new Error('Missing event log overlay')
    fireEvent.click(overlay)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('copies runtime diagnostic entries to clipboard', async () => {
    const onClose = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, 'clipboard')

    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    render(
      <EventLogViewer
        events={sampleEvents}
        onClose={onClose}
        onRestore={vi.fn()}
        currentIndex={0}
        runtimeErrors={[
          {
            id: 'runtime-1',
            kind: 'error',
            timestamp: Date.now(),
            message: 'Mobile crash in renderer',
          },
        ]}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /copy runtime entry runtime-1/i }))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })

    if (originalClipboard) {
      Object.defineProperty(window.navigator, 'clipboard', originalClipboard)
    } else {
      Reflect.deleteProperty(window.navigator, 'clipboard')
    }
  })

  it('shows event-level copy/export controls and history badges', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, 'clipboard')

    Object.defineProperty(window.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    render(
      <EventLogViewer
        events={sampleEventsWithHistory}
        onClose={vi.fn()}
        onRestore={vi.fn()}
        currentIndex={1}
      />
    )

    expect(screen.getByRole('button', { name: /download event log as json/i })).toBeInTheDocument()
    expect(screen.getByText('Current')).toBeInTheDocument()
    expect(screen.getByText('Undone')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /copy event 1/i }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })

    if (originalClipboard) {
      Object.defineProperty(window.navigator, 'clipboard', originalClipboard)
    } else {
      Reflect.deleteProperty(window.navigator, 'clipboard')
    }
  })

  it('orders events by full timestamp with newest first (year-month-day time)', () => {
    const now = Date.now()
    const mixedOrderEvents: GraphDomainEvent[] = [
      {
        type: 'NodeUpdated',
        timestamp: now + 60_000,
        nodeId: 'n1',
      } as unknown as GraphDomainEvent,
      {
        type: 'NodeAdded',
        timestamp: now - 60_000,
        nodeId: 'n1',
      } as unknown as GraphDomainEvent,
      {
        type: 'NodeRemoved',
        timestamp: now,
        nodeId: 'n1',
      } as unknown as GraphDomainEvent,
    ]

    const { container } = render(
      <EventLogViewer
        events={mixedOrderEvents}
        onClose={vi.fn()}
        onRestore={vi.fn()}
        currentIndex={3}
      />
    )

    const renderedTypes = Array.from(container.querySelectorAll('.log-entry .type')).map((node) =>
      node.textContent?.trim()
    )

    expect(renderedTypes).toEqual(['NodeUpdated', 'NodeRemoved', 'NodeAdded'])

    const renderedTimes = Array.from(container.querySelectorAll('.log-entry .time')).map(
      (node) => node.textContent?.trim() ?? ''
    )
    expect(renderedTimes[0]).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  })

  it('treats currentIndex=0 as latest state fallback after refresh', () => {
    render(
      <EventLogViewer
        events={sampleEventsWithHistory}
        onClose={vi.fn()}
        onRestore={vi.fn()}
        currentIndex={0}
      />
    )

    expect(screen.queryByText('Undone')).not.toBeInTheDocument()
    expect(screen.getByText('Current')).toBeInTheDocument()
  })
})
