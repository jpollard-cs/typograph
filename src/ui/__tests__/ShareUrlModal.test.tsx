import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ShareUrlModal } from '../ShareUrlModal'

describe('ShareUrlModal', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens in open mode with autofocused URL input and validates allowlist before submit', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(<ShareUrlModal mode="open" onClose={onClose} onSubmit={onSubmit} />)

    expect(screen.getByRole('dialog', { name: 'Open from URL' })).toBeInTheDocument()
    expect(
      screen.getByText(/raw\.githubusercontent\.com or gist\.githubusercontent\.com/i)
    ).toBeInTheDocument()

    const input = screen.getByLabelText('Document URL')
    expect(input).toHaveFocus()

    fireEvent.change(input, { target: { value: 'https://evil.example.com/doc.json' } })
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/not allowed/i)
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.change(input, {
      target: { value: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
        integrity: undefined,
      })
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('copies via primary action and shows inline Copied success', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(
      <ShareUrlModal
        mode="copy"
        initialUrl="https://raw.githubusercontent.com/o/r/main/doc.typograph.json"
        onClose={onClose}
        onSubmit={onSubmit}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Copy share link' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Copy Typograph link' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
        integrity: undefined,
      })
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Copied')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('reveals optional integrity field and passes it through on submit', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(<ShareUrlModal mode="open" onClose={vi.fn()} onSubmit={onSubmit} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add integrity (optional)' }))
    fireEvent.change(screen.getByLabelText('Document URL'), {
      target: { value: 'https://gist.githubusercontent.com/u/id/raw/file.typograph.json' },
    })
    fireEvent.change(screen.getByLabelText('Integrity (optional)'), {
      target: { value: 'sha256-abc' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        url: 'https://gist.githubusercontent.com/u/id/raw/file.typograph.json',
        integrity: 'sha256-abc',
      })
    })
  })

  it('closes on Escape and Cancel', () => {
    const onClose = vi.fn()
    render(<ShareUrlModal mode="open" onClose={onClose} onSubmit={vi.fn()} />)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('shows submit errors inline instead of closing', async () => {
    const onClose = vi.fn()
    const onSubmit = vi.fn().mockRejectedValue(new Error('Network failed'))

    render(
      <ShareUrlModal
        mode="open"
        initialUrl="https://raw.githubusercontent.com/o/r/main/doc.typograph.json"
        onClose={onClose}
        onSubmit={onSubmit}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Network failed')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('submits on Enter from the URL field', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(<ShareUrlModal mode="copy" onClose={vi.fn()} onSubmit={onSubmit} />)

    const input = screen.getByLabelText('Document URL')
    fireEvent.change(input, {
      target: { value: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json' },
    })
    fireEvent.submit(input.closest('form')!)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1)
    })
  })

  it('shows visualization focus banner when focus props are provided', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(
      <ShareUrlModal
        mode="copy"
        initialUrl="https://raw.githubusercontent.com/o/r/main/doc.typograph.json"
        focus={{ nodeId: 'checkout', block: 'mermaid:0', label: 'Checkout flow' }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    )

    expect(screen.getByRole('dialog', { name: 'Copy link to visualization' })).toBeInTheDocument()
    expect(screen.getByText('This visualization')).toBeInTheDocument()
    expect(screen.getByText('Checkout flow')).toBeInTheDocument()
    expect(screen.getByText(/open this visualization focused/i)).toBeInTheDocument()
    expect(screen.getByText('checkout')).toBeInTheDocument()
    expect(screen.getByText('mermaid:0')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Copy Typograph link' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
  })
})
