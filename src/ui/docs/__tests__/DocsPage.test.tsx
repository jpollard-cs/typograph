import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DocsPage } from '../DocsPage'

describe('DocsPage', () => {
  it('publishes the current CLI contract and release status', () => {
    render(<DocsPage />)

    expect(
      screen.getByRole('heading', { name: 'Local diagrams, pinned runtime' })
    ).toBeInTheDocument()
    expect(
      screen.getByText('evolve beside the system and documentation they explain', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getAllByText('typograph eject', { exact: false })).toHaveLength(2)
    expect(
      screen.getByText('typograph types resolve . --frozen-lockfile', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByText('typograph types lock create .', { exact: false })).toBeInTheDocument()
    expect(
      screen.getByText('Version 0.1 is a release candidate', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'See the system and the reasoning.' })).toBeVisible()
    expect(
      screen.getByRole('img', {
        name: 'Typograph editor showing a connected system map and document controls',
      })
    ).toHaveAttribute('src', './editor-overview.jpg')
    expect(
      screen.getByRole('complementary', { name: 'Planned remote references' })
    ).toHaveTextContent('Foundation in place; signed remote references are planned.')
    expect(screen.queryByText('Apache-2.0', { exact: false })).not.toBeInTheDocument()
  })

  it('moves through the product tour with direct and sequential controls', () => {
    render(<DocsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Live editing' }))
    expect(
      screen.getByRole('img', {
        name: 'Typograph node editor with Markdown source and rendered Mermaid preview side by side',
      })
    ).toHaveAttribute('src', './node-editor-preview.jpg')

    fireEvent.click(screen.getByRole('button', { name: 'Mobile' }))
    expect(
      screen.getByRole('img', {
        name: 'Typograph mobile editor with a system map, large touch controls, and the quick actions menu open',
      })
    ).toHaveAttribute('src', './mobile-editor-actions.jpg')

    fireEvent.click(screen.getByRole('button', { name: 'Next screenshot' }))
    expect(
      screen.getByRole('img', {
        name: 'Typograph editor showing a connected system map and document controls',
      })
    ).toBeVisible()

    fireEvent.keyDown(screen.getByRole('region', { name: 'Typograph editor tour' }), {
      key: 'ArrowLeft',
    })
    expect(
      screen.getByRole('img', {
        name: 'Typograph mobile editor with a system map, large touch controls, and the quick actions menu open',
      })
    ).toBeVisible()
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
