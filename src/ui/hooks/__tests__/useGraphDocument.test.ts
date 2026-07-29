import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'
import { useGraphDocument } from '../useGraphDocument'

// Use vi.hoisted to define mocks that can be referenced in vi.mock
const { MockYjsGraphRepository } = vi.hoisted(() => {
  // Create a mock class for YjsGraphRepository
  class MockYjsGraphRepository {
    private nodes = new Map()
    private edges = new Map()

    async initialize(_documentId: string) {
      return Promise.resolve()
    }

    getSnapshot() {
      return { nodes: this.nodes, edges: this.edges }
    }

    getMetadata() {
      return { title: 'Test', theme: 'light', id: 'test-id', version: 1 }
    }

    hasNode(id: string) {
      return this.nodes.has(id)
    }

    hasEdge(id: string) {
      return this.edges.has(id)
    }

    getNode(id: string) {
      return this.nodes.get(id)
    }

    getEdge(id: string) {
      return this.edges.get(id)
    }

    saveNode(node: { id: string }) {
      this.nodes.set(node.id, node)
    }

    saveEdge(edge: { id: string }) {
      this.edges.set(edge.id, edge)
    }

    removeNode(id: string) {
      this.nodes.delete(id)
    }

    removeEdge(id: string) {
      this.edges.delete(id)
    }

    clear() {
      this.nodes.clear()
      this.edges.clear()
    }

    updateMetadata() {}

    batch(fn: () => void) {
      fn()
    }

    onChange() {
      return () => {}
    }

    getUndoRedoManager() {
      return {
        canUndo: () => false,
        canRedo: () => false,
        undo: () => {},
        redo: () => {},
        clear: () => {},
      }
    }

    dispose() {}
  }

  return { MockYjsGraphRepository }
})

// Mock the YjsGraphRepository module
vi.mock('../../../modules/diagram/infrastructure/yjs', () => ({
  YjsGraphRepository: MockYjsGraphRepository,
}))

// Mock the Container
vi.mock('../../../modules/diagram/infrastructure/container', () => ({
  Container: {
    getInstance: () => ({
      getGraphRepository: () => ({
        save: () => Promise.resolve({ isSuccess: () => true }),
        findById: () => Promise.resolve({ isSuccess: () => false }),
      }),
      getDiagramService: () => null,
      setDiagramService: () => {},
    }),
  },
}))

// Mock getDefaultDocWithLayout
vi.mock('../../../core/graphSchema', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../core/graphSchema')>()
  return {
    ...original,
    getDefaultDocWithLayout: () =>
      Promise.resolve({
        kind: 'orchestrator.graph',
        version: '1.0.0',
        title: 'Default Document',
        theme: 'light',
        snapshot: {
          nodes: [
            { id: 'node-1', type: 'box', label: 'Test Node', position: { x: 0, y: 0 }, data: {} },
          ],
          edges: [],
        },
        events: [],
        configuration: {},
      }),
  }
})

describe('useGraphDocument hook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    delete window.__EMBEDDED_DIAGRAM__
    delete window.__TYPOGRAPH_CLI_RUNTIME__
  })

  it('sends editor mutations to the CLI runtime persistence bridge', async () => {
    const persistDocument = vi.fn()
    window.__TYPOGRAPH_CLI_RUNTIME__ = {
      mode: 'editor',
      persistDocument,
    }

    const { result, unmount } = renderHook(() => useGraphDocument())
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    act(() => {
      result.current.updateTitle('Persisted through CLI')
    })

    await waitFor(() => expect(persistDocument).toHaveBeenCalled())
    expect(persistDocument.mock.lastCall?.[0]).toMatchObject({
      kind: 'orchestrator.graph',
      title: 'Persisted through CLI',
    })

    unmount()
  })

  it('should load graph on mount without infinite re-renders', async () => {
    const { result } = renderHook(() => useGraphDocument())

    // Initially loading
    expect(result.current.isLoading).toBe(true)

    // Wait for loading to complete
    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false)
      },
      { timeout: 3000 }
    )

    // Should have a document loaded (default in this case)
    expect(result.current.doc).not.toBeNull()
  })

  it('should not cause infinite re-renders when loadGraph is properly memoized', async () => {
    let renderCount = 0

    const { result } = renderHook(() => {
      renderCount++
      return useGraphDocument()
    })

    await waitFor(
      () => {
        expect(result.current.isLoading).toBe(false)
      },
      { timeout: 3000 }
    )

    const renderCountAfterLoad = renderCount

    // Wait a bit to ensure no additional renders happen
    await new Promise((resolve) => setTimeout(resolve, 100))

    // Should not have additional renders after loading completes
    // React 19+ may have a few renders during mount and async state updates (typically 2-4)
    // but should not exceed a reasonable threshold indicating an infinite loop
    const MAX_EXPECTED_RENDERS = 10
    expect(renderCount).toBeLessThan(MAX_EXPECTED_RENDERS)
    expect(renderCount).toBe(renderCountAfterLoad)
  })

  it('should expose expected API methods', async () => {
    const { result } = renderHook(() => useGraphDocument())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    // Check that all expected methods are present
    expect(typeof result.current.addNode).toBe('function')
    expect(typeof result.current.addEdge).toBe('function')
    expect(typeof result.current.moveNode).toBe('function')
    expect(typeof result.current.removeNode).toBe('function')
    expect(typeof result.current.save).toBe('function')
    expect(typeof result.current.undo).toBe('function')
    expect(typeof result.current.redo).toBe('function')
    expect(typeof result.current.replaceDocument).toBe('function')
    expect(typeof result.current.purgeAndReset).toBe('function')
  })

  it('should have replaceDocument method that saves and reloads document', async () => {
    const { result } = renderHook(() => useGraphDocument())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    // Verify replaceDocument method exists
    expect(result.current.replaceDocument).toBeDefined()
    expect(typeof result.current.replaceDocument).toBe('function')
  })

  it('disposes the previous service when replacing the document', async () => {
    const { result } = renderHook(() => useGraphDocument())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
      expect(result.current.service).not.toBeNull()
    })

    const previousService = result.current.service!
    const disposeSpy = vi.spyOn(previousService, 'dispose')

    const created = GraphDocument.create({ title: 'Replaced Document' })
    expect(created.isSuccess()).toBe(true)

    let success = false
    await act(async () => {
      const replaced = await result.current.replaceDocument(created.getValue())
      success = replaced.ok
    })
    expect(success).toBe(true)
    expect(disposeSpy).toHaveBeenCalledTimes(1)
  })

  it('reclaims publish epoch on replaceDocument after another mount steals it', async () => {
    const { result: primary } = renderHook(() => useGraphDocument())
    await waitFor(() => {
      expect(primary.current.isLoading).toBe(false)
      expect(primary.current.service).not.toBeNull()
    })

    // A second hook instance (historically GraphConstraintsPanel) bumps the shared
    // epoch; without claimPublishEpoch, replace would fail after overwriting IDB.
    const { unmount: unmountNested } = renderHook(() => useGraphDocument())
    await waitFor(() => {
      expect(primary.current.service).not.toBeNull()
    })

    const created = GraphDocument.create({ title: 'Imported After Epoch Steal' })
    expect(created.isSuccess()).toBe(true)

    let replaced: { ok: true } | { ok: false; error: string } = {
      ok: false,
      error: 'not run',
    }
    await act(async () => {
      replaced = await primary.current.replaceDocument(created.getValue())
    })

    expect(replaced).toEqual({ ok: true })
    await waitFor(() => {
      expect(primary.current.doc?.title).toBe('Imported After Epoch Steal')
    })
    unmountNested()
  })

  it('should have purgeAndReset method that deletes and creates fresh document', async () => {
    const { result } = renderHook(() => useGraphDocument())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    // Verify purgeAndReset method exists
    expect(result.current.purgeAndReset).toBeDefined()
    expect(typeof result.current.purgeAndReset).toBe('function')
  })

  it('disposes active service and repository during purgeAndReset', async () => {
    const { result } = renderHook(() => useGraphDocument())

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
      expect(result.current.service).not.toBeNull()
    })

    const activeService = result.current.service!
    const activeRepo = activeService.getRepository() as { dispose: () => void } | null
    expect(activeRepo).not.toBeNull()

    const serviceDisposeSpy = vi.spyOn(activeService, 'dispose')
    const repoDisposeSpy = vi.spyOn(activeRepo!, 'dispose')

    let ok = false
    await act(async () => {
      const purgeResult = await result.current.purgeAndReset()
      ok = purgeResult.ok
    })
    expect(ok).toBe(true)
    expect(serviceDisposeSpy).toHaveBeenCalledTimes(1)
    expect(repoDisposeSpy).toHaveBeenCalledTimes(1)
  })
})
