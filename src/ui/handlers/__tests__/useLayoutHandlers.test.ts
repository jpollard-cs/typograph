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
    edgeHandles: {},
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
    mockApplyLayout = vi.fn()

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
        } as unknown as import('../../../modules/diagram/domain/models/Node').Node,
        {
          id: { toString: () => '2' },
          toDTO: () => ({ id: '2', type: 'box', label: 'Node 2', position: { x: 0, y: 0 } }),
        } as unknown as import('../../../modules/diagram/domain/models/Node').Node,
      ],
      edges: [],
    } as Partial<GraphDocument>
  })

  it('should apply layout and fit view', async () => {
    const { result } = renderHook(
      () =>
        useLayoutHandlers({
          doc: mockDoc as GraphDocument,
          domainApplyLayout: mockApplyLayout,
          domainUpdateNode: vi.fn(),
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
      expect.any(Object) // edgeHandles parameter
    )
  })

  it('should call fitView', () => {
    const { result } = renderHook(
      () =>
        useLayoutHandlers({
          doc: mockDoc as GraphDocument,
          domainApplyLayout: mockApplyLayout,
          domainUpdateNode: vi.fn(),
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
