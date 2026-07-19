import { render, screen } from '@testing-library/react'

import { PluginsPage } from '../PluginsPage'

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
})
