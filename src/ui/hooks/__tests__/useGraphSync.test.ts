import { renderHook } from '@testing-library/react'
import { beforeEach, vi } from 'vitest'

import { getContrastRatio } from '../../../core/themeUtils'
import { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'
import { COMPACT_HANDLE_BITS } from '../../utils/compactHandles'
import { useGraphSync } from '../useGraphSync'

import type { TTheme } from '../../../core/graphSchema'
import type { ColorVisionMode } from '../../../services/preferences'
import type { AppNode } from '../../../types/reactflow'

describe('useGraphSync', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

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
    colorVisionMode: 'default' as ColorVisionMode,
    renderTheme: 'light' as TTheme,
    version: 1,
    setRFNodes: vi.fn(),
    setRFEdges: vi.fn(),
    setNodeData: vi.fn(),
    relabelEdge: vi.fn(),
    restyleEdge: vi.fn(),
    removeEdge: vi.fn(),
    onOpenDetails: vi.fn(),
    addNeighborWrapper: vi.fn(),
    addReferencedNeighbor: vi.fn(),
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

  it('snapshots domain collections once per document version', () => {
    const baseDoc = createMockDoc() as unknown as Record<string, unknown>
    const nodes = baseDoc.nodes
    const edges = baseDoc.edges
    let nodeReads = 0
    let edgeReads = 0
    const doc = { ...baseDoc }

    Object.defineProperties(doc, {
      nodes: {
        configurable: true,
        get: () => {
          nodeReads += 1
          return nodes
        },
      },
      edges: {
        configurable: true,
        get: () => {
          edgeReads += 1
          return edges
        },
      },
    })

    const props = { ...createDefaultProps(), doc: doc as unknown as GraphDocument }
    const { rerender } = renderHook(({ version }) => useGraphSync({ ...props, version }), {
      initialProps: { version: 1 },
    })

    expect(nodeReads).toBe(1)
    expect(edgeReads).toBe(1)

    rerender({ version: 1 })
    expect(nodeReads).toBe(1)
    expect(edgeReads).toBe(1)

    rerender({ version: 2 })
    expect(nodeReads).toBe(2)
    expect(edgeReads).toBe(2)
  })

  it('reuses unchanged node and edge objects during a partial sync', () => {
    const props = createDefaultProps()
    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const setEdgesUpdater = props.setRFEdges.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([]) as AppNode[]
    const freshEdges = setEdgesUpdater([])
    const staleNodes = [
      {
        ...freshNodes[0],
        data: { ...freshNodes[0].data, label: 'Stale label' },
      },
      freshNodes[1],
    ]

    const nextNodes = setNodesUpdater(staleNodes) as AppNode[]
    const nextEdges = setEdgesUpdater(freshEdges)

    expect(nextNodes).not.toBe(staleNodes)
    expect(nextNodes[0]).not.toBe(staleNodes[0])
    expect(nextNodes[1]).toBe(staleNodes[1])
    expect(nextEdges).toBe(freshEdges)
  })

  it('keeps parentId after in-place doc mutation when version changes', () => {
    const childNode = {
      id: { toString: () => 'child-1' },
      type: 'box',
      label: 'Child',
      position: { x: 100, y: 100 },
      parentId: undefined,
      data: { toDTO: () => ({}) },
    }

    const doc = createMockDoc({
      nodes: [childNode],
      edges: [],
    })

    let currentNodes = [
      {
        id: 'child-1',
        type: 'box',
        position: { x: 100, y: 100 },
        parentId: undefined,
        data: {},
        selected: false,
        dragging: false,
      },
    ]

    const setRFNodes = vi.fn((updater: unknown) => {
      if (typeof updater === 'function') {
        currentNodes = updater(currentNodes)
      } else {
        currentNodes = updater as typeof currentNodes
      }
    })

    const props = {
      ...createDefaultProps(),
      doc,
      setRFNodes,
    }

    const { rerender } = renderHook(({ version }) => useGraphSync({ ...props, version }), {
      initialProps: { version: 1 },
    })

    // Mutate the SAME document object in-place (repository sync behavior)
    const mutableDoc = doc as unknown as { nodes: unknown[] }
    mutableDoc.nodes = [
      {
        id: { toString: () => 'group-1' },
        type: 'group',
        label: 'Group',
        position: { x: 10, y: 10 },
        parentId: undefined,
        data: { toDTO: () => ({ width: 300, height: 200 }) },
      },
      {
        ...childNode,
        position: { x: 40, y: 80 }, // child now local to group
        parentId: 'group-1',
      },
    ]

    rerender({ version: 2 })

    const syncedChild = currentNodes.find((n) => n.id === 'child-1')
    expect(syncedChild?.parentId).toBe('group-1')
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

  it('maps graphId from node data into ReactFlow node data', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-ref' },
          type: 'box',
          label: 'Reference Node',
          position: { x: 100, y: 100 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-99' }) },
        },
      ],
      edges: [],
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    expect(typeof setNodesUpdater).toBe('function')

    const mappedNodes = setNodesUpdater([])
    expect(mappedNodes).toHaveLength(1)
    expect(mappedNodes[0].data.graphId).toBe('remote-doc-99')
  })

  it('maps descriptionPanelHeight from node data into ReactFlow node data', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-sized' },
          type: 'box',
          label: 'Sized Node',
          position: { x: 100, y: 100 },
          parentId: undefined,
          data: { toDTO: () => ({ descriptionPanelHeight: 920 }) },
        },
      ],
      edges: [],
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    expect(typeof setNodesUpdater).toBe('function')

    const mappedNodes = setNodesUpdater([])
    expect(mappedNodes).toHaveLength(1)
    expect(mappedNodes[0].data.descriptionPanelHeight).toBe(920)
  })

  it('maps the graph size and referenced directional handles into node data', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      edges: [
        {
          id: { toString: () => 'edge-directional' },
          source: 'node-1',
          target: 'node-2',
          sourceHandle: 'source-right',
          targetHandle: 'target-left',
          label: '',
          data: {},
        },
      ],
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const mappedNodes = setNodesUpdater([]) as AppNode[]
    expect(mappedNodes[0].data.nodeCount).toBe(2)
    expect(mappedNodes[0].data.compactHandleMask).toBe(COMPACT_HANDLE_BITS.sourceRight)
    expect(mappedNodes[1].data.compactHandleMask).toBe(COMPACT_HANDLE_BITS.targetLeft)
  })

  it('does not skip node updates when descriptionPanelHeight changes', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-sized' },
          type: 'box',
          label: 'Sized Node',
          position: { x: 100, y: 100 },
          parentId: undefined,
          data: { toDTO: () => ({ descriptionPanelHeight: 760 }) },
        },
      ],
      edges: [],
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([])
    const currentNodes = [
      {
        ...freshNodes[0],
        data: {
          ...freshNodes[0].data,
          descriptionPanelHeight: 300,
        },
      },
    ]

    const result = setNodesUpdater(currentNodes)
    expect(result).not.toBe(currentNodes)
    expect(result[0].data.descriptionPanelHeight).toBe(760)
  })

  it('does not skip node updates when graphId changes', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-ref' },
          type: 'box',
          label: 'Reference Node',
          position: { x: 100, y: 100 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-100' }) },
        },
      ],
      edges: [],
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([])
    const currentNodes = [
      {
        ...freshNodes[0],
        data: {
          ...freshNodes[0].data,
          graphId: undefined,
        },
      },
    ]

    const result = setNodesUpdater(currentNodes)
    expect(result).not.toBe(currentNodes)
    expect(result[0].data.graphId).toBe('remote-doc-100')
  })

  it('resolves remote indicator icon with node override, type override, then default fallback', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'remote-type-icon' },
          type: 'service',
          label: 'Remote Type Icon',
          position: { x: 40, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-1' }) },
        },
        {
          id: { toString: () => 'remote-node-icon' },
          type: 'service',
          label: 'Remote Node Icon',
          position: { x: 120, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-2', remoteIcon: '🔗' }) },
        },
        {
          id: { toString: () => 'remote-default-icon' },
          type: 'unknown-type',
          label: 'Remote Default Icon',
          position: { x: 200, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-3' }) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            icon: '🧩',
            remoteIcon: 'fa-solid fa-diagram-project',
          },
        ],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))
    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const mappedNodes = setNodesUpdater([]) as AppNode[]

    expect(mappedNodes.find((n) => n.id === 'remote-type-icon')?.data.remoteIndicatorIcon).toBe(
      'fa-solid fa-diagram-project'
    )
    expect(mappedNodes.find((n) => n.id === 'remote-node-icon')?.data.remoteIndicatorIcon).toBe(
      '🔗'
    )
    expect(mappedNodes.find((n) => n.id === 'remote-default-icon')?.data.remoteIndicatorIcon).toBe(
      'fa-solid fa-up-right-from-square'
    )
  })

  it('does not skip node updates when quick action type ids change', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-quick' },
          type: 'box',
          label: 'Quick Node',
          position: { x: 120, y: 80 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [{ type: 'box', label: 'Box', icon: '📦', color: '#3b82f6' }],
        quickActionTypes: ['box'],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([])
    const currentNodes = [
      {
        ...freshNodes[0],
        data: {
          ...freshNodes[0].data,
          quickActionTypeIds: [],
        },
      },
    ]

    const result = setNodesUpdater(currentNodes)
    expect(result).not.toBe(currentNodes)
    expect(result[0].data.quickActionTypeIds).toEqual(['box'])
  })

  it('does not skip node updates when available node types change', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      nodes: [
        {
          id: { toString: () => 'node-types' },
          type: 'box',
          label: 'Type Node',
          position: { x: 60, y: 40 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [{ type: 'box', label: 'Updated Box', icon: '📦', color: '#3b82f6' }],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([])
    const currentNodes = [
      {
        ...freshNodes[0],
        data: {
          ...freshNodes[0].data,
          availableTypes: [{ type: 'box', label: 'Old Label', icon: '📦' }],
        },
      },
    ]

    const result = setNodesUpdater(currentNodes)
    expect(result).not.toBe(currentNodes)
    expect(result[0].data.availableTypes).toEqual([
      expect.objectContaining({ type: 'box', label: 'Updated Box' }),
    ])
  })

  it('does not skip node updates when mermaid appearance changes', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      theme: 'pastel',
      nodes: [
        {
          id: { toString: () => 'node-mermaid' },
          type: 'box',
          label: 'Mermaid Node',
          position: { x: 40, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [{ type: 'box', label: 'Box', icon: '📦', color: '#3b82f6' }],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const freshNodes = setNodesUpdater([])
    const currentNodes = [
      {
        ...freshNodes[0],
        data: {
          ...freshNodes[0].data,
          mermaidTheme: 'default',
          mermaidDarkMode: true,
          mermaidThemeVariables: { actorBkg: '#123456' },
        },
      },
    ]

    const result = setNodesUpdater(currentNodes)
    expect(result).not.toBe(currentNodes)
    expect(result[0].data.mermaidTheme).toBe(freshNodes[0].data.mermaidTheme)
    expect(result[0].data.mermaidDarkMode).toBe(freshNodes[0].data.mermaidDarkMode)
    expect(result[0].data.mermaidThemeVariables).toEqual(freshNodes[0].data.mermaidThemeVariables)
  })

  it('applies node type theme overrides for the active document theme', () => {
    const props = createDefaultProps()
    props.renderTheme = 'dark'
    props.doc = createMockDoc({
      theme: 'dark',
      nodes: [
        {
          id: { toString: () => 'node-themed' },
          type: 'box',
          label: 'Themed Node',
          position: { x: 40, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [
          {
            type: 'box',
            label: 'Box',
            style: {
              bgColor: '#ffffff',
              textColor: '#111111',
              borderColor: '#334155',
            },
            themeStyles: {
              dark: {
                bgColor: '#111827',
                textColor: '#f9fafb',
              },
            },
          },
        ],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const mappedNodes = setNodesUpdater([])
    expect(mappedNodes[0].data.bgColor).toBe('#111827')
    expect(mappedNodes[0].data.textColor).toBe('#f9fafb')
    expect(mappedNodes[0].data.borderColor).toBe('#334155')
  })

  it('keeps remote nodes type-styled when a type style exists', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      theme: 'light',
      nodes: [
        {
          id: { toString: () => 'node-remote-typed' },
          type: 'service',
          label: 'Remote Typed',
          position: { x: 40, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({ graphId: 'remote-doc-typed' }) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [
          {
            type: 'service',
            label: 'Service',
            style: {
              bgColor: '#fef3c7',
              textColor: '#1f2937',
              borderColor: '#f59e0b',
            },
          },
        ],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const mappedNodes = setNodesUpdater([])
    const nodeData = mappedNodes[0].data

    expect(nodeData.bgColor).toBe('#fef3c7')
    expect(nodeData.textColor).toBe('#1f2937')
    expect(nodeData.borderColor).toBe('#f59e0b')
    expect(nodeData.renderBgColor).toBe('#fef3c7')
  })

  it('computes contrast-safe render colors for node output data', () => {
    const props = createDefaultProps()
    props.doc = createMockDoc({
      theme: 'dark',
      nodes: [
        {
          id: { toString: () => 'node-contrast' },
          type: 'service',
          label: 'Contrast Node',
          position: { x: 40, y: 20 },
          parentId: undefined,
          data: { toDTO: () => ({}) },
        },
      ],
      edges: [],
      configuration: {
        nodeTypes: [],
        appearance: {},
      },
    })

    renderHook(() => useGraphSync(props))

    const setNodesUpdater = props.setRFNodes.mock.calls[0]?.[0]
    const mappedNodes = setNodesUpdater([])
    const nodeData = mappedNodes[0].data

    expect(typeof nodeData.renderBgColor).toBe('string')
    expect(typeof nodeData.renderTextColor).toBe('string')
    expect(typeof nodeData.renderBorderColor).toBe('string')
    expect(typeof nodeData.renderMutedColor).toBe('string')

    const contrast = getContrastRatio(nodeData.renderTextColor, nodeData.renderBgColor)
    expect(contrast).toBeGreaterThanOrEqual(4.5)
  })
})
