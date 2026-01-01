import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useLinkModeHandlers } from '../useLinkModeHandlers'

describe('useLinkModeHandlers', () => {
  let mockAddEdge: (sourceId: string, targetId: string) => void

  beforeEach(() => {
    mockAddEdge = vi.fn() as any
  })

  it('should initialize with link mode off', () => {
    const { result } = renderHook(() =>
      useLinkModeHandlers({
        domainAddEdge: mockAddEdge,
      })
    )

    expect(result.current.linkMode).toBe(false)
    expect(result.current.linkModeFirstNode).toBe(null)
  })

  it('should start link mode with first node', () => {
    const { result } = renderHook(() =>
      useLinkModeHandlers({
        domainAddEdge: mockAddEdge,
      })
    )

    act(() => {
      result.current.handleStartLinkMode('node1')
    })

    expect(result.current.linkMode).toBe(true)
    expect(result.current.linkModeFirstNode).toBe('node1')
  })

  it('should connect two nodes and exit link mode', () => {
    const { result } = renderHook(() =>
      useLinkModeHandlers({
        domainAddEdge: mockAddEdge,
      })
    )

    act(() => {
      result.current.handleStartLinkMode('node1')
    })

    act(() => {
      result.current.handleLinkModeTap('node2')
    })

    expect(mockAddEdge).toHaveBeenCalledWith('node1', 'node2')
    expect(result.current.linkMode).toBe(false)
    expect(result.current.linkModeFirstNode).toBe(null)
  })

  it('should not connect node to itself', () => {
    const { result } = renderHook(() =>
      useLinkModeHandlers({
        domainAddEdge: mockAddEdge,
      })
    )

    act(() => {
      result.current.handleStartLinkMode('node1')
    })

    act(() => {
      result.current.handleLinkModeTap('node1')
    })

    expect(mockAddEdge).not.toHaveBeenCalled()
  })

  it('should toggle link mode', () => {
    const { result } = renderHook(() =>
      useLinkModeHandlers({
        domainAddEdge: mockAddEdge,
      })
    )

    act(() => {
      result.current.handleToggleLinkMode()
    })

    expect(result.current.linkMode).toBe(true)

    act(() => {
      result.current.handleToggleLinkMode()
    })

    expect(result.current.linkMode).toBe(false)
    expect(result.current.linkModeFirstNode).toBe(null)
  })
})
