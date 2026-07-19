import { render, screen } from '@testing-library/react'

import { PluginsPage } from '../PluginsPage'

function expectSeparatedCopy(label: string, copy: string): void {
  expect(screen.getByText(label).parentElement).toHaveTextContent(`${label} ${copy}`)
}

describe('PluginsPage', () => {
  it('presents the built-in chart plugin and its real product screenshot', () => {
    render(<PluginsPage />)

    expect(screen.getByRole('heading', { level: 1, name: 'Plugins' })).toBeInTheDocument()
    expect(screen.getByText('Built in')).toBeInTheDocument()
    expect(
      screen.getByRole('img', {
        name: /interactive release confidence line chart with two toggleable series/i,
      })
    ).toHaveAttribute('src', expect.stringContaining('data-chart-plugin'))
    expect(
      screen.getByRole('heading', { name: 'Document syntax' }).parentElement
    ).toHaveTextContent(/not Chart\.js configuration/i)
    expect(screen.getByText(/Chart\.js 4\.5\.1/i)).toBeInTheDocument()
  })

  it('distinguishes strict portability from plugin trust and sandboxing', () => {
    render(<PluginsPage />)

    expect(
      screen.getByRole('heading', { name: /what --strict-portable means/i })
    ).toBeInTheDocument()
    expect(screen.getByText(/offline dependency-closure check/i)).toBeInTheDocument()
    expect(screen.getByText(/not publisher attestation/i)).toBeInTheDocument()
    expect(screen.getByText(/identity is not safety/i)).toBeInTheDocument()
    expect(screen.getByText(/Opening a document never installs a plugin/i)).toBeInTheDocument()
  })

  it('documents the proposed host-owned protocol without presenting it as shipped', () => {
    render(<PluginsPage />)

    expect(screen.getByRole('heading', { name: 'Plugin protocol' })).toBeInTheDocument()
    expect(
      screen.getByText('not functionality available in version 0.1', { exact: false })
    ).toBeInTheDocument()
    expectSeparatedCopy('Plugin', 'immutable projection')
    expectSeparatedCopy('Typed command', 'intent + capability + revision')
    expectSeparatedCopy('Host use case', 'authorize + validate invariants')
    expectSeparatedCopy('Commit', 'persist + domain events')
    expectSeparatedCopy('Host-owned state changes', 'Plugins submit commands from immutable')
    expectSeparatedCopy('Expected rejection is data', 'accepted | rejected exposes authorization')
    expectSeparatedCopy('Declarative extension merging', 'Closed data strategies')
    expectSeparatedCopy('Bounded hooks', 'Capabilities, time, memory')
    expect(
      screen.getByRole('link', { name: /plugin mutation protocol 1.0 draft/ })
    ).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/docs/spec/plugin-mutation-1.0-draft.md'
    )
    expect(
      screen.getByRole('link', { name: /Markdown visualization protocol 1.0 draft/ })
    ).toHaveAttribute(
      'href',
      'https://github.com/jpollard-cs/typograph/blob/main/docs/spec/markdown-visualization-1.0-draft.md'
    )
  })

  it('tracks bounded CLI rendering as a future plugin capability', () => {
    render(<PluginsPage />)

    expect(screen.getByRole('heading', { name: 'Future CLI rendering' })).toBeInTheDocument()
    expect(screen.getByText(/visualization-only HTML file/i)).toBeInTheDocument()
    expect(screen.getByText(/host will own output paths/i)).toBeInTheDocument()
  })
})
