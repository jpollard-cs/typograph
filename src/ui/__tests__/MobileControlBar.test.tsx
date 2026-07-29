import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { MobileControlBar } from '../MobileControlBar'

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({
    fitView: vi.fn(),
  }),
}))

describe('MobileControlBar', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows referenced graph in add-node submenu, not top-level actions', () => {
    const onInsertGraphRefLinked = vi.fn()

    render(
      <MobileControlBar
        nodeTypes={[
          { type: 'service', label: 'Service', icon: 'fa-solid fa-cube' },
          { type: 'tool', label: 'Tool', icon: 'fa-solid fa-wrench' },
        ]}
        onAddNode={vi.fn()}
        onInsertGraphRefLinked={onInsertGraphRefLinked}
        selectionCount={1}
      />
    )

    fireEvent.click(screen.getByTitle('Quick Actions'))
    expect(screen.queryByText('Referenced Graph')).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('New Node').closest('button')!)
    fireEvent.click(screen.getByText('Referenced Graph').closest('button')!)

    expect(onInsertGraphRefLinked).toHaveBeenCalledTimes(1)
  })

  it('uses configured quick action type ids for add submenu', () => {
    render(
      <MobileControlBar
        nodeTypes={[
          { type: 'service', label: 'Service', icon: 'fa-solid fa-cube' },
          { type: 'tool', label: 'Tool', icon: 'fa-solid fa-wrench' },
          { type: 'repo', label: 'Repo', icon: 'fa-solid fa-code-branch' },
        ]}
        quickActionTypeIds={['repo']}
        onAddNode={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTitle('Quick Actions'))
    fireEvent.click(screen.getByText('New Node').closest('button')!)

    expect(screen.getByText('Repo')).toBeInTheDocument()
    expect(screen.queryByText('Service')).not.toBeInTheDocument()
    expect(screen.queryByText('Tool')).not.toBeInTheDocument()
  })

  it('keeps View Docs and Fit View in read-only mode without edit actions', () => {
    const onViewSelectedDocs = vi.fn()

    render(
      <MobileControlBar
        readOnly
        selectionCount={1}
        nodeTypes={[{ type: 'service', label: 'Service', icon: 'fa-solid fa-cube' }]}
        onAddNode={vi.fn()}
        onViewSelectedDocs={onViewSelectedDocs}
      />
    )

    expect(screen.queryByTitle('Doc Panel')).not.toBeInTheDocument()
    expect(screen.getByTitle('View Docs')).toBeInTheDocument()
    expect(screen.getByTitle('Fit View')).toBeInTheDocument()
    expect(screen.queryByTitle('Quick Actions')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTitle('View Docs'))
    expect(onViewSelectedDocs).toHaveBeenCalledTimes(1)
  })

  it('disables View Docs in read-only mode until a single node is selected', () => {
    render(
      <MobileControlBar
        readOnly
        selectionCount={0}
        nodeTypes={[{ type: 'service', label: 'Service', icon: 'fa-solid fa-cube' }]}
        onAddNode={vi.fn()}
        onViewSelectedDocs={vi.fn()}
      />
    )

    expect(screen.getByTitle('Select a node to view its document')).toBeDisabled()
  })
})
