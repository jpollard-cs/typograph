import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useImportHandlers } from '../useImportHandlers'

const { getImportPluginMock, registerMock, loadGraphDocFromJsonMock } = vi.hoisted(() => ({
  getImportPluginMock: vi.fn(),
  registerMock: vi.fn(),
  loadGraphDocFromJsonMock: vi.fn((dto) => dto),
}))

vi.mock('../../../core/document', () => ({
  loadGraphDocFromJson: loadGraphDocFromJsonMock,
}))

vi.mock('../../../core/graphSchema', () => ({
  GraphDoc: {
    parse: vi.fn((dto) => dto),
  },
}))

vi.mock('../../../modules/diagram/infrastructure/mappers/GraphDocumentMapper', () => ({
  GraphDocumentMapper: {
    toDomain: vi.fn((dto) => dto),
  },
}))

vi.mock('../../../core/plugins/registry', () => ({
  pluginRegistry: {
    getImportPlugin: getImportPluginMock,
  },
}))

vi.mock('../../../modules/diagram/application/services/DocumentRegistryService', () => ({
  documentRegistry: {
    register: registerMock,
  },
}))

describe('useImportHandlers', () => {
  let mockReplaceDocument: (doc: any) => Promise<boolean>

  beforeEach(() => {
    vi.clearAllMocks()
    loadGraphDocFromJsonMock.mockImplementation((dto) => dto)
    mockReplaceDocument = vi.fn().mockResolvedValue(true) as any
  })

  it('imports valid JSON and calls success callback', async () => {
    const onImportSuccess = vi.fn()
    const { result } = renderHook(() =>
      useImportHandlers({
        replaceDocument: mockReplaceDocument,
        onImportSuccess,
      })
    )

    const mockFile = new File(
      [JSON.stringify({ title: 'Test', snapshot: { nodes: [], edges: [] } })],
      'test.json',
      { type: 'application/json' }
    )

    await act(async () => {
      await result.current.handleImportJSON(mockFile)
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(loadGraphDocFromJsonMock).toHaveBeenCalledTimes(1)
    expect(mockReplaceDocument).toHaveBeenCalledTimes(1)
    expect(onImportSuccess).toHaveBeenCalledTimes(1)
  })

  it('imports plugin payloads without registering phantom document ids', async () => {
    const onImportSuccess = vi.fn()
    getImportPluginMock.mockReturnValue({
      import: vi.fn().mockResolvedValue({
        title: 'Plugin Graph',
        snapshot: { nodes: [], edges: [] },
      }),
    } as any)

    const { result } = renderHook(() =>
      useImportHandlers({
        replaceDocument: mockReplaceDocument,
        onImportSuccess,
      })
    )

    const mockFile = new File(['plugin'], 'plugin.demo', { type: 'text/plain' })
    await act(async () => {
      result.current.handlePluginImport('demo', mockFile)
      await new Promise((resolve) => setTimeout(resolve, 100))
    })

    expect(mockReplaceDocument).toHaveBeenCalledTimes(1)
    expect(onImportSuccess).toHaveBeenCalledTimes(1)
    expect(registerMock).not.toHaveBeenCalled()
  })

  it('exposes both import handlers', () => {
    const { result } = renderHook(() => useImportHandlers({ replaceDocument: mockReplaceDocument }))

    expect(result.current.handleImportJSON).toBeDefined()
    expect(result.current.handlePluginImport).toBeDefined()
  })
})
