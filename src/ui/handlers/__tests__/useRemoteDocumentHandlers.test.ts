import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRemoteDocumentHandlers } from '../useRemoteDocumentHandlers'

const { fetchRemoteDocumentMock, buildShareLinkMock, toDomainMock } = vi.hoisted(() => ({
  fetchRemoteDocumentMock: vi.fn(),
  buildShareLinkMock: vi.fn(),
  toDomainMock: vi.fn(),
}))

vi.mock('../../../core/share', async () => {
  const actual = await vi.importActual<typeof import('../../../core/share')>('../../../core/share')
  return {
    ...actual,
    fetchRemoteDocument: fetchRemoteDocumentMock,
    buildShareLink: buildShareLinkMock,
  }
})

vi.mock('../../../modules/diagram/infrastructure/mappers/GraphDocumentMapper', () => ({
  GraphDocumentMapper: {
    toDomain: toDomainMock,
  },
}))

describe('useRemoteDocumentHandlers', () => {
  const replaceDocument = vi.fn()
  const onLoadSuccess = vi.fn()
  let alertMock: ReturnType<typeof vi.fn>
  let promptMock: ReturnType<typeof vi.fn>
  let writeTextMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    replaceDocument.mockResolvedValue({ ok: true })
    toDomainMock.mockImplementation((doc) => doc)
    fetchRemoteDocumentMock.mockResolvedValue({
      doc: { title: 'Remote', snapshot: { nodes: [], edges: [] } },
      finalUrl: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
    })
    buildShareLinkMock.mockReturnValue(
      'https://typograph.local/?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fdoc.typograph.json'
    )
    alertMock = vi.fn()
    promptMock = vi.fn(() => null)
    writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window, 'alert', { configurable: true, writable: true, value: alertMock })
    Object.defineProperty(window, 'prompt', {
      configurable: true,
      writable: true,
      value: promptMock,
    })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(window, 'alert')
    Reflect.deleteProperty(window, 'prompt')
  })

  it('opens share modals instead of using window.prompt', () => {
    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: true,
        onLoadSuccess,
      })
    )

    expect(result.current.shareModalMode).toBeNull()

    act(() => {
      result.current.handleOpenFromUrl()
    })
    expect(result.current.shareModalMode).toBe('open')

    act(() => {
      result.current.closeShareModal()
    })
    expect(result.current.shareModalMode).toBeNull()

    act(() => {
      result.current.handleCopyShareLink()
    })
    expect(result.current.shareModalMode).toBe('copy')
    expect(promptMock).not.toHaveBeenCalled()
  })

  it('loads a remote document from modal submit', async () => {
    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: false,
        onLoadSuccess,
      })
    )

    await act(async () => {
      await result.current.submitOpenFromUrl({
        url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      })
    })

    expect(fetchRemoteDocumentMock).toHaveBeenCalledWith(
      'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      { integrity: undefined }
    )
    expect(replaceDocument).toHaveBeenCalled()
    expect(result.current.remoteSessionActive).toBe(true)
    expect(result.current.remoteSourceUrl).toBe(
      'https://raw.githubusercontent.com/o/r/main/doc.typograph.json'
    )
    expect(onLoadSuccess).toHaveBeenCalled()
  })

  it('builds and copies a share link from modal submit', async () => {
    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: false,
      })
    )

    await act(async () => {
      await result.current.submitCopyShareLink({
        url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
        integrity: 'sha256-abc',
      })
    })

    expect(buildShareLinkMock).toHaveBeenCalledWith({
      siteOrigin: window.location.href,
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      integrity: 'sha256-abc',
    })
    expect(writeTextMock).toHaveBeenCalledWith(
      'https://typograph.local/?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fdoc.typograph.json'
    )
    expect(alertMock).not.toHaveBeenCalled()
  })

  it('appends visualization focus params when copying from viz share modal', async () => {
    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: false,
        shareLinkDefaults: { theme: 'dark', cvd: 'red-green' },
      })
    )

    act(() => {
      result.current.handleCopyVisualizationShareLink({
        nodeId: 'checkout',
        block: 'mermaid:0',
        label: 'Checkout',
      })
    })
    expect(result.current.shareModalMode).toBe('copy')
    expect(result.current.pendingVisualizationShare).toEqual({
      nodeId: 'checkout',
      block: 'mermaid:0',
      label: 'Checkout',
    })

    await act(async () => {
      await result.current.submitCopyShareLink({
        url: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      })
    })

    expect(buildShareLinkMock).toHaveBeenCalledWith({
      siteOrigin: window.location.href,
      documentUrl: 'https://raw.githubusercontent.com/o/r/main/doc.typograph.json',
      integrity: undefined,
      node: 'checkout',
      block: 'mermaid:0',
      theme: 'dark',
      cvd: 'red-green',
      embed: undefined,
    })
  })

  it('document-level copy clears pending visualization focus', () => {
    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: false,
      })
    )

    act(() => {
      result.current.handleCopyVisualizationShareLink({
        nodeId: 'n1',
        block: 'typograph-chart:0',
      })
    })
    act(() => {
      result.current.handleCopyShareLink()
    })
    expect(result.current.pendingVisualizationShare).toBeNull()
    expect(result.current.shareModalMode).toBe('copy')
  })

  it('keeps alert for boot-time ?url= load failures', async () => {
    const search =
      '?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fdoc.typograph.json'
    const originalSearch = window.location.search
    window.history.replaceState({}, '', `/${search}`)
    fetchRemoteDocumentMock.mockRejectedValueOnce(new Error('Boot load failed'))

    const { result } = renderHook(() =>
      useRemoteDocumentHandlers({
        replaceDocument,
        ready: true,
      })
    )

    await waitFor(() => {
      expect(alertMock).toHaveBeenCalledWith('Boot load failed')
    })
    await waitFor(() => {
      expect(result.current.shareBootSettled).toBe(true)
    })
    expect(result.current.remoteSessionActive).toBe(false)

    window.history.replaceState({}, '', `/${originalSearch}`)
  })

  it('boots ?url= over local hydrate once ready and settles shareBootSettled', async () => {
    const search =
      '?url=https%3A%2F%2Fraw.githubusercontent.com%2Fo%2Fr%2Fmain%2Fdoc.typograph.json&node=mermaid&block=mermaid%3A0'
    const originalSearch = window.location.search
    window.history.replaceState({}, '', `/${search}`)

    const { result, rerender } = renderHook(
      ({ ready }: { ready: boolean }) =>
        useRemoteDocumentHandlers({
          replaceDocument,
          ready,
          onLoadSuccess,
        }),
      { initialProps: { ready: false } }
    )

    expect(result.current.shareBootSettled).toBe(false)
    expect(fetchRemoteDocumentMock).not.toHaveBeenCalled()

    rerender({ ready: true })

    await waitFor(() => {
      expect(replaceDocument).toHaveBeenCalled()
    })
    await waitFor(() => {
      expect(result.current.remoteSessionActive).toBe(true)
      expect(result.current.shareBootSettled).toBe(true)
    })
    expect(result.current.pendingShareFocus?.nodeId).toBe('mermaid')
    expect(onLoadSuccess).toHaveBeenCalled()

    window.history.replaceState({}, '', `/${originalSearch}`)
  })
})
