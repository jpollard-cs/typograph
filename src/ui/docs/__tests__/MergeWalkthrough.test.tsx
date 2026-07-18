import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { MergeWalkthrough } from '../MergeWalkthrough'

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
    expect(screen.getByText('never array index')).toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: /Outcomes/ }))
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByText('needs-review')).toBeVisible()
    expect(within(panel).getByText('never write a document')).toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: /CLI/ }))
    expect(screen.getByText('typograph.merge-report')).toBeVisible()
    expect(screen.getByText('no plugin execution')).toBeVisible()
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
