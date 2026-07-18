import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CliRuntimeApp } from '../CliRuntimeApp'

import type { CliRuntimeClient, CliSaveStatus } from '../runtimeClient'

vi.mock('../../../ui/shell/Shell', () => ({
  Shell: ({ statusIndicator }: { statusIndicator: React.ReactNode }) => statusIndicator,
}))

describe('CliRuntimeApp', () => {
  it('exposes save errors to pointer and keyboard users', () => {
    const status: CliSaveStatus = { state: 'error', message: 'The source file changed.' }
    const client = {
      getSaveStatus: () => status,
      mode: 'editor',
      subscribeToSaveStatus: () => () => undefined,
    } as unknown as CliRuntimeClient

    render(<CliRuntimeApp client={client} />)

    const indicator = screen.getByRole('status', { name: /the source file changed/i })
    expect(indicator).toHaveAttribute('tabindex', '0')
    expect(indicator).toHaveAttribute('title', 'The source file changed.')
    expect(indicator).toHaveClass('cli-runtime-status-error')
  })
})
