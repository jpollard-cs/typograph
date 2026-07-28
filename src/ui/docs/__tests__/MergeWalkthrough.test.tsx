import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MergeWalkthrough } from '../MergeWalkthrough'

function expectSeparatedCopy(label: string, copy: string): void {
  expect(screen.getByText(label).parentElement).toHaveTextContent(`${label} ${copy}`)
}

describe('MergeWalkthrough', () => {
  it('starts with the portable document envelope', () => {
    render(<MergeWalkthrough />)

    expect(screen.getByRole('tab', { name: /Envelope/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Envelope')
    expect(screen.getByRole('group', { name: 'Typograph document schema tree' })).toBeVisible()
    expect(screen.getByText('typograph.document')).toBeVisible()
  })

  it('moves directly between identity, outcomes, and CLI evidence', () => {
    render(<MergeWalkthrough />)

    fireEvent.click(screen.getByRole('tab', { name: /Identity/ }))
    expect(screen.getByText('Public API')).toBeVisible()
    expect(screen.getByText('Stable through reordering')).toBeVisible()
    expectSeparatedCopy('Identity survives edits', 'Renaming, moving, or reordering')
    expectSeparatedCopy('Similar nodes stay separate', 'Each distinct ID remains distinct')

    fireEvent.click(screen.getByRole('tab', { name: /Merge/ }))
    expectSeparatedCopy('Online collaboration', 'CRDT/Yjs convergence')
    expectSeparatedCopy('Offline/source control', 'Three-way semantic merge')

    fireEvent.click(screen.getByRole('tab', { name: /Outcomes/ }))
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByText('needs-review')).toBeVisible()
    expect(within(panel).getByText('review report only')).toBeVisible()
    expectSeparatedCopy('Deterministic preview', 'Unresolved conflicts')
    expectSeparatedCopy('Explicit resolution', 'Choose a branch')

    fireEvent.click(screen.getByRole('tab', { name: /CLI/ }))
    expect(screen.getByText('typograph.merge-report')).toBeVisible()
    expect(screen.getByText('plugin-free execution')).toBeVisible()
  })

  it('supports the tablist keyboard navigation contract', () => {
    render(<MergeWalkthrough />)

    const envelopeTab = screen.getByRole('tab', { name: /Envelope/ })
    fireEvent.keyDown(envelopeTab, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: /Identity/ })).toHaveAttribute('aria-selected', 'true')

    const identityTab = screen.getByRole('tab', { name: /Identity/ })
    fireEvent.keyDown(identityTab, { key: 'End' })
    expect(screen.getByRole('tab', { name: /CLI/ })).toHaveAttribute('aria-selected', 'true')

    const cliTab = screen.getByRole('tab', { name: /CLI/ })
    fireEvent.keyDown(cliTab, { key: 'Home' })
    expect(envelopeTab).toHaveAttribute('aria-selected', 'true')
  })
})
