import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DocsPage } from '../DocsPage'

describe('DocsPage', () => {
  it('publishes the current CLI contract and release status', () => {
    render(<DocsPage />)

    expect(
      screen.getByRole('heading', { name: 'Local diagrams, pinned runtime' })
    ).toBeInTheDocument()
    expect(
      screen.getByText('evolve beside the code and documentation they explain', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getAllByText('typograph eject', { exact: false })).toHaveLength(2)
    expect(
      screen.getByText('typograph types resolve . --frozen-lockfile', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByText('typograph types lock create .', { exact: false })).toBeInTheDocument()
    expect(
      screen.getByText('Version 0.1 is a release candidate', { exact: false })
    ).toBeInTheDocument()
    expect(screen.queryByText('Apache-2.0', { exact: false })).not.toBeInTheDocument()
  })

  it('links back to the editor and the canonical source repository', () => {
    render(<DocsPage />)

    expect(screen.getByRole('link', { name: 'Typograph home' })).toHaveAttribute(
      'href',
      '../?landing=true'
    )
    expect(screen.getByRole('link', { name: 'Typograph source on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph'
    )
  })
})
