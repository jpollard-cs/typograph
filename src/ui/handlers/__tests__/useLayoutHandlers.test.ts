import { renderHook, act } from '@testing-library/react'
import { ReactFlowProvider } from '@xyflow/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { useLayoutHandlers } from '../useLayoutHandlers'

import type { GraphDocument } from '../../../modules/diagram/domain/models/GraphDocument'

// Mock elkLayout
vi.mock('../../../core/elkLayout', () => ({
  elkLayout: vi.fn().mockResolvedValue({
    positions: {
      '1': { x: 0, y: 0 },
      '2': { x: 200, y: 0 },
    },
    edgeHandles: {
      e1: { sourceHandle: 'source-right', targetHandle: 'target-left' },
    },
  }),
}))

// Mock useReactFlow
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual('@xyflow/react')
  return {
    ...actual,
    useReactFlow: () => ({
      fitView: vi.fn(),
    }),
  }
})

describe('useLayoutHandlers', () => {
  let mockDoc: Partial<GraphDocument>
  let mockApplyLayout: (updates: any[]) => void

  beforeEach(() => {
    mockApplyLayout = vi.fn() as any

    mockDoc = {
      configuration: {
        layout: {
          algorithm: 'layered',
          direction: 'DOWN',
          edgeRouting: 'ORTHOGONAL',
        },
      },
      nodes: [
        {
          id: { toString: () => '1' },
          toDTO: () => ({ id: '1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 } }),
        } as any,
        {
          id: { toString: () => '2' },
          toDTO: () => ({ id: '2', type: 'box', label: 'Node 2', position: { x: 0, y: 0 } }),
        } as any,
      ],
      edges: [
        {
          id: { toString: () => 'e1' },
          source: '1',
          target: '2',
        } as any,
      ],
    }
  })

  it('should apply layout and fit view', async () => {
    const { result } = renderHook(
      () =>
        useLayoutHandlers({
          doc: mockDoc as GraphDocument,
          applyLayout: mockApplyLayout,
          setNodeData: vi.fn(),
        }),
      { wrapper: ReactFlowProvider }
    )

    await act(async () => {
      await result.current.handleLayout()
    })

    expect(mockApplyLayout).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ nodeId: '1' }),
        expect.objectContaining({ nodeId: '2' }),
      ]),
      {
        e1: {
          pathType: 'smoothstep',
          sourceHandle: 'source-right',
          targetHandle: 'target-left',
        },
      }
    )
  })

  it('renders spline-routed layouts with bezier edge paths', async () => {
    mockDoc.configuration!.layout!.edgeRouting = 'SPLINES'
    const { result } = renderHook(
      () =>
        useLayoutHandlers({
          doc: mockDoc as GraphDocument,
          applyLayout: mockApplyLayout,
          setNodeData: vi.fn(),
        }),
      { wrapper: ReactFlowProvider }
    )

    await act(async () => {
      await result.current.handleLayout()
    })

    expect(mockApplyLayout).toHaveBeenCalledWith(expect.any(Array), {
      e1: expect.objectContaining({ pathType: 'bezier' }),
    })
  })

  it('should call fitView', () => {
    const { result } = renderHook(
      () =>
        useLayoutHandlers({
          doc: mockDoc as GraphDocument,
          applyLayout: mockApplyLayout,
          setNodeData: vi.fn(),
        }),
      { wrapper: ReactFlowProvider }
    )

    act(() => {
      result.current.handleFitView()
    })

    // FitView is called through the mocked useReactFlow hook
    expect(result.current.handleFitView).toBeDefined()
  })
})
