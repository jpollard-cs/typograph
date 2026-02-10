import { fireEvent, render, screen } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { QuickActionsFab } from '../QuickActionsFab'

describe('QuickActionsFab', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows referenced graph action only in the add-node submenu', () => {
    const onInsertGraphRefLinked = vi.fn()

    render(
      <QuickActionsFab
        nodeTypes={[
          { type: 'service', label: 'Service', icon: 'fa-solid fa-cube' },
          { type: 'tool', label: 'Tool', icon: 'fa-solid fa-wrench' },
        ]}
        onAddNode={vi.fn()}
        onInsertGraphRefLinked={onInsertGraphRefLinked}
        selectionCount={1}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Quick Actions' }))
    expect(screen.queryByRole('button', { name: 'Referenced Graph' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'New Node' }))
    const refButton = screen.getByRole('button', { name: 'Referenced Graph' })
    expect(refButton).toHaveClass('graph-ref')
    fireEvent.click(refButton)

    expect(onInsertGraphRefLinked).toHaveBeenCalledTimes(1)
  })

  it('uses configured quick action type ids for add submenu', () => {
    render(
      <QuickActionsFab
        nodeTypes={[
          { type: 'service', label: 'Service', icon: 'fa-solid fa-cube' },
          { type: 'tool', label: 'Tool', icon: 'fa-solid fa-wrench' },
          { type: 'repo', label: 'Repo', icon: 'fa-solid fa-code-branch' },
        ]}
        quickActionTypeIds={['repo', 'tool']}
        onAddNode={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Quick Actions' }))
    fireEvent.click(screen.getByRole('button', { name: 'New Node' }))

    expect(screen.getByRole('button', { name: 'Repo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tool' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Service' })).not.toBeInTheDocument()
  })
})
