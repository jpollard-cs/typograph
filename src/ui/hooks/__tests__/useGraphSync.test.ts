import { renderHook } from '@testing-library/react'
import { vi } from 'vitest'

import { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'
import { useGraphSync } from '../useGraphSync'

describe('useGraphSync', () => {
  const createMockDoc = (overrides = {}): GraphDocument =>
    ({
      id: 'doc-1',
      nodes: [
        {
          id: { toString: () => 'node-1' },
          type: 'box',
          label: 'Node 1',
          position: { x: 100, y: 100 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
        {
          id: { toString: () => 'node-2' },
          type: 'box',
          label: 'Node 2',
          position: { x: 200, y: 200 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [
        {
          id: { toString: () => 'edge-1' },
          source: { toString: () => 'node-1' },
          target: { toString: () => 'node-2' },
          label: 'connects',
          data: {},
        },
      ],
      configuration: {
        nodeTypes: [{ type: 'box', label: 'Box', icon: '📦', color: '#3b82f6' }],
        appearance: {},
      },
      theme: 'light',
      ...overrides,
    }) as unknown as GraphDocument

  const createDefaultProps = () => ({
    doc: createMockDoc(),
    version: 1,
    setRFNodes: vi.fn(),
    setRFEdges: vi.fn(),
    domainUpdateNode: vi.fn(),
    domainUpdateEdge: vi.fn(),
    domainRemoveEdge: vi.fn(),
    onOpenDetails: vi.fn(),
    addNeighborWrapper: vi.fn(),
    deleteNodeWrapper: vi.fn(),
    handleStartLinkMode: vi.fn(),
    handleLinkModeTap: vi.fn(),
    linkMode: false,
    linkModeFirstNode: null,
    groupMode: false,
    groupModeNodes: new Set<string>(),
    dragTargetGroupId: null,
    dragLeavingGroupId: null,
    lineageMode: null,
    onExitLineageMode: vi.fn(),
  })

  it('calls setRFNodes when doc is defined', () => {
    const props = createDefaultProps()
    renderHook(() => useGraphSync(props))

    expect(props.setRFNodes).toHaveBeenCalled()
  })

  it('calls setRFEdges when doc is defined', () => {
    const props = createDefaultProps()
    renderHook(() => useGraphSync(props))

    expect(props.setRFEdges).toHaveBeenCalled()
  })

  it('does not call setRFNodes when doc is undefined', () => {
    const props = { ...createDefaultProps(), doc: undefined }
    renderHook(() => useGraphSync(props))

    expect(props.setRFNodes).not.toHaveBeenCalled()
  })

  it('does not call setRFEdges when doc is undefined', () => {
    const props = { ...createDefaultProps(), doc: undefined }
    renderHook(() => useGraphSync(props))

    expect(props.setRFEdges).not.toHaveBeenCalled()
  })

  it('re-syncs when version changes', () => {
    const props = createDefaultProps()
    const { rerender } = renderHook(({ version }) => useGraphSync({ ...props, version }), {
      initialProps: { version: 1 },
    })

    vi.clearAllMocks()

    rerender({ version: 2 })

    expect(props.setRFNodes).toHaveBeenCalled()
    expect(props.setRFEdges).toHaveBeenCalled()
  })

  it('handles group mode without errors', () => {
    const props = {
      ...createDefaultProps(),
      groupMode: true,
      groupModeNodes: new Set(['node-1']),
    }

    expect(() => {
      renderHook(() => useGraphSync(props))
    }).not.toThrow()
  })

  it('handles link mode without errors', () => {
    const props = {
      ...createDefaultProps(),
      linkMode: true,
      linkModeFirstNode: 'node-1',
    }

    expect(() => {
      renderHook(() => useGraphSync(props))
    }).not.toThrow()
  })
})
