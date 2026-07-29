import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useImportHandlers } from '../useImportHandlers'

const {
  getImportPluginMock,
  registerMock,
  openTypographFilesMock,
  openTypographDocumentWithPackPayloadsMock,
} = vi.hoisted(() => ({
  getImportPluginMock: vi.fn(),
  registerMock: vi.fn(),
  openTypographFilesMock: vi.fn(),
  openTypographDocumentWithPackPayloadsMock: vi.fn(),
}))

vi.mock('../../open/openTypographFiles', () => ({
  openTypographFiles: openTypographFilesMock,
  openTypographDocumentWithPackPayloads: openTypographDocumentWithPackPayloadsMock,
  reportTypePackDiagnostics: vi.fn(),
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

vi.mock('../../../core/typeSystem', async () => {
  const actual = await vi.importActual<typeof import('../../../core/typeSystem')>(
    '../../../core/typeSystem'
  )
  return {
    ...actual,
    supportsDirectoryPicker: () => false,
  }
})

describe('useImportHandlers', () => {
  let mockReplaceDocument: (doc: any) => Promise<{ ok: true } | { ok: false; error: string }>

  beforeEach(() => {
    vi.clearAllMocks()
    mockReplaceDocument = vi.fn().mockResolvedValue({ ok: true }) as any
    openTypographFilesMock.mockResolvedValue({
      doc: { title: 'Test', snapshot: { nodes: [], edges: [] } },
      resolution: { ok: true, packs: [], types: [], typesById: {}, diagnostics: [] },
      diagnosticsMessage: '',
    })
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
    })

    expect(openTypographFilesMock).toHaveBeenCalledTimes(1)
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

  it('routes json plugin imports through multi-file open', async () => {
    const { result } = renderHook(() => useImportHandlers({ replaceDocument: mockReplaceDocument }))
    const files = [
      new File(['{}'], 'doc.typograph.json'),
      new File(['{}'], 'pack.typograph-types.json'),
    ]

    await act(async () => {
      result.current.handlePluginImport('json', files)
      await new Promise((resolve) => setTimeout(resolve, 50))
    })

    expect(openTypographFilesMock).toHaveBeenCalledWith(files)
  })

  it('exposes folder open handler', () => {
    const { result } = renderHook(() => useImportHandlers({ replaceDocument: mockReplaceDocument }))

    expect(result.current.handleImportJSON).toBeDefined()
    expect(result.current.handlePluginImport).toBeDefined()
    expect(result.current.handleOpenTypographDocument).toBeDefined()
    expect(result.current.handleOpenTypographFolder).toBeDefined()
    expect(result.current.supportsFolderOpen).toBe(false)
  })
})
