import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import editorOverviewImage from '../assets/editor-overview.jpg'
import mobileEditorActionsImage from '../assets/mobile-editor-actions.jpg'
import nodeEditorPreviewImage from '../assets/node-editor-preview.jpg'
import { DocsPage } from '../DocsPage'

describe('DocsPage', () => {
  it('publishes the current CLI contract and release status', () => {
    render(<DocsPage />)

    expect(screen.getByRole('heading', { name: 'Open documents you control' })).toBeInTheDocument()
    expect(
      screen.getByText('portable open format for diagrams and deep documentation', {
        exact: false,
      })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sharing documents' })).toBeInTheDocument()
    expect(screen.getAllByText('?url=', { exact: false }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('are not auto-fetched', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('base64', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Focus, theme, and embed' })).toBeInTheDocument()
    expect(screen.getByText('mermaid:N', { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('embed=1', { exact: false }).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('heading', { name: 'Collaboration status' })).toBeInTheDocument()
    expect(screen.getByText('CRDT/Yjs lineage', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Remote documents' })).toBeInTheDocument()
    expect(screen.getByText('graphId', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Type systems / packs' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Portability and export' })).toBeInTheDocument()
    expect(screen.getByText('Markdown table or CSV', { exact: false })).toBeInTheDocument()
    expect(screen.queryByText('Export Snapshot (HTML)', { exact: false })).not.toBeInTheDocument()
    expect(screen.getAllByText('typograph eject', { exact: false })).toHaveLength(2)
    expect(screen.getAllByText('typograph render mermaid', { exact: false })).toHaveLength(3)
    expect(screen.getAllByText('typograph merge', { exact: false })).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'Review and merge' })).toBeInTheDocument()
    expect(
      screen.getByText('A conflicted merge produces no document output', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Image rendering' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How document merging works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rich node content' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Data charts' })).toBeInTheDocument()
    expect(screen.getByText('```typograph-chart', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'plugin protocol walkthrough' })).toHaveAttribute(
      'href',
      '../plugins/#protocol'
    )
    expect(
      screen.getByText('same Mermaid and ELK layout support', { exact: false })
    ).toBeInTheDocument()
    expect(
      screen.getByText('typograph types resolve . --frozen-lockfile', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByText('typograph types lock create .', { exact: false })).toBeInTheDocument()
    expect(
      screen.getByText('Version 0.1 remains a release candidate', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Software supply chain' })).toBeInTheDocument()
    expect(
      screen.getByText('Newly published versions wait seven days', { exact: false })
    ).toBeInTheDocument()
    expect(screen.getByText('separate no-checkout OIDC job', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /security policy/ })).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/SECURITY.md'
    )
    expect(screen.getByRole('link', { name: /release process/ })).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/docs/RELEASING.md'
    )
    expect(screen.getByRole('heading', { name: 'See the system and the reasoning.' })).toBeVisible()
    expect(
      screen.getByRole('img', {
        name: 'Typograph editor showing a connected system map and document controls',
      })
    ).toHaveAttribute('src', editorOverviewImage)
    expect(screen.queryByText('Apache-2.0', { exact: false })).not.toBeInTheDocument()
  })

  it('links the CLI guide to the merge walkthrough and its formal specifications', () => {
    render(<DocsPage />)

    expect(
      screen.getByRole('link', { name: 'Walk through the document model and merge decisions' })
    ).toHaveAttribute('href', '#document-merge')
    expect(screen.getByRole('link', { name: /portable document 2.0/ })).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/docs/spec/typograph-document-2.0.md'
    )
    expect(screen.getByRole('link', { name: /semantic merge 1.0/ })).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/docs/spec/typograph-merge-1.0.md'
    )
  })

  it('moves through the product tour with direct and sequential controls', () => {
    render(<DocsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Live editing' }))
    expect(
      screen.getByRole('img', {
        name: 'Typograph node editor with Markdown source and rendered Mermaid preview side by side',
      })
    ).toHaveAttribute('src', nodeEditorPreviewImage)

    fireEvent.click(screen.getByRole('button', { name: 'Mobile' }))
    expect(
      screen.getByRole('img', {
        name: 'Typograph mobile editor with a system map, large touch controls, and the quick actions menu open',
      })
    ).toHaveAttribute('src', mobileEditorActionsImage)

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
