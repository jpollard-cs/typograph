import { renderHook, act } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

import { useToolbarState } from '../useToolbarState'

const mockTypes = [
  { type: 'service', label: 'Service', icon: '🧩' },
  { type: 'database', label: 'Database', icon: '💾' },
  { type: 'api', label: 'API', icon: '🔌' },
  { type: 'queue', label: 'Queue', icon: '📬' },
  { type: 'cache', label: 'Cache', icon: '⚡' },
]

describe('useToolbarState', () => {
  it('should filter node types based on search', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    expect(result.current.filteredTypes).toHaveLength(5)

    act(() => {
      result.current.setFilter('data')
    })

    expect(result.current.filteredTypes).toHaveLength(1)
    expect(result.current.filteredTypes[0].type).toBe('database')
  })

  it('should return first 4 types as quick types', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    expect(result.current.quickTypes).toHaveLength(4)
    expect(result.current.quickTypes.map((t) => t.type)).toEqual([
      'service',
      'database',
      'api',
      'queue',
    ])
  })

  it('should use configured quick action types when provided', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        quickActionTypeIds: ['queue', 'service', 'cache'],
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    expect(result.current.quickTypes.map((t) => t.type)).toEqual(['queue', 'service', 'cache'])
  })

  it('should reset state when selection changes', () => {
    const { result, rerender } = renderHook(
      ({ selected }) =>
        useToolbarState({
          nodeTypes: mockTypes,
          onAddNode: vi.fn(),
          selected,
        }),
      { initialProps: { selected: true } }
    )

    act(() => {
      result.current.setShowNodeTypes(true)
      result.current.setFilter('test')
    })

    expect(result.current.showNodeTypes).toBe(true)
    expect(result.current.filter).toBe('test')

    rerender({ selected: false })

    expect(result.current.showNodeTypes).toBe(false)
    expect(result.current.filter).toBe('')
  })

  it('should handle node type click', () => {
    const onAddNode = vi.fn()
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode,
        selected: true,
      })
    )

    act(() => {
      result.current.setShowNodeTypes(true)
      result.current.setFilter('test')
    })

    act(() => {
      result.current.handleNodeTypeClick('service')
    })

    expect(onAddNode).toHaveBeenCalledWith('service')
    expect(result.current.showNodeTypes).toBe(false)
    expect(result.current.filter).toBe('')
  })

  it('should handle add connection', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    expect(result.current.showNodeTypes).toBe(false)

    act(() => {
      result.current.handleAddConnection()
    })

    expect(result.current.showNodeTypes).toBe(true)
  })

  it('should handle back button navigation', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    act(() => {
      result.current.setShowNodeTypes(true)
      result.current.setFilter('test')
      result.current.setSearchFocused(true)
    })

    // First back clears search
    act(() => {
      result.current.handleBack()
    })

    expect(result.current.filter).toBe('')
    expect(result.current.searchFocused).toBe(false)
    expect(result.current.showNodeTypes).toBe(true)

    // Second back closes submenu
    act(() => {
      result.current.handleBack()
    })

    expect(result.current.showNodeTypes).toBe(false)
  })

  it('should filter types case-insensitively', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    act(() => {
      result.current.setFilter('API')
    })

    expect(result.current.filteredTypes).toHaveLength(1)
    expect(result.current.filteredTypes[0].type).toBe('api')
  })

  it('should return all types when filter is empty', () => {
    const { result } = renderHook(() =>
      useToolbarState({
        nodeTypes: mockTypes,
        onAddNode: vi.fn(),
        selected: true,
      })
    )

    expect(result.current.filteredTypes).toHaveLength(5)
    expect(result.current.filteredTypes).toEqual(mockTypes)
  })
})
