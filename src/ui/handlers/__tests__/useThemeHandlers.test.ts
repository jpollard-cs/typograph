import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useThemeHandlers } from '../useThemeHandlers'

import type { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'

describe('useThemeHandlers', () => {
  let mockDoc: Partial<GraphDocument>
  let mockUpdateTheme: (theme: any) => void
  let mockUpdateConfiguration: (config: any) => void

  beforeEach(() => {
    mockUpdateTheme = vi.fn() as any
    mockUpdateConfiguration = vi.fn() as any

    mockDoc = {
      theme: 'light',
      configuration: {
        appearance: {
          background: 'dots',
          mermaidTheme: 'default',
        },
      },
    } as Partial<GraphDocument>
  })

  it('should change theme', () => {
    const { result } = renderHook(() =>
      useThemeHandlers({
        doc: mockDoc as GraphDocument,
        domainUpdateTheme: mockUpdateTheme,
        domainUpdateConfiguration: mockUpdateConfiguration,
      })
    )

    act(() => {
      result.current.handleThemeChange('dark')
    })

    expect(mockUpdateTheme).toHaveBeenCalledWith('dark')
  })

  it('should change background', () => {
    const { result } = renderHook(() =>
      useThemeHandlers({
        doc: mockDoc as GraphDocument,
        domainUpdateTheme: mockUpdateTheme,
        domainUpdateConfiguration: mockUpdateConfiguration,
      })
    )

    act(() => {
      result.current.handleBackgroundChange('lines')
    })

    expect(mockUpdateConfiguration).toHaveBeenCalledWith({
      appearance: {
        background: 'lines',
        mermaidTheme: 'default',
      },
    })
  })

  it('should change mermaid theme', () => {
    const { result } = renderHook(() =>
      useThemeHandlers({
        doc: mockDoc as GraphDocument,
        domainUpdateTheme: mockUpdateTheme,
        domainUpdateConfiguration: mockUpdateConfiguration,
      })
    )

    act(() => {
      result.current.handleMermaidThemeChange('dark')
    })

    expect(mockUpdateConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({
        appearance: expect.objectContaining({
          mermaidTheme: 'dark',
        }),
      })
    )
  })

  it('should not update when doc is null', () => {
    const { result } = renderHook(() =>
      useThemeHandlers({
        doc: null,
        domainUpdateTheme: mockUpdateTheme,
        domainUpdateConfiguration: mockUpdateConfiguration,
      })
    )

    act(() => {
      result.current.handleThemeChange('dark')
    })

    expect(mockUpdateTheme).not.toHaveBeenCalled()
  })
})
