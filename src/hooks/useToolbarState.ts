import { useState, useCallback, useEffect } from 'react'

export interface NodeType {
  type: string
  label: string
  icon?: string
}

export interface UseToolbarStateOptions {
  nodeTypes: NodeType[]
  onAddNode: (type: string) => void
  selected?: boolean
}

export interface UseToolbarStateReturn {
  showNodeTypes: boolean
  filter: string
  searchFocused: boolean
  quickTypes: NodeType[]
  filteredTypes: NodeType[]
  handleAddConnection: () => void
  handleBack: () => void
  handleNodeTypeClick: (type: string) => void
  setFilter: (filter: string) => void
  setSearchFocused: (focused: boolean) => void
  setShowNodeTypes: (show: boolean) => void
}

/**
 * Custom hook for managing node toolbar state (type selection, filtering, navigation)
 *
 * @param options Configuration options
 * @returns Toolbar state and handlers
 *
 * @example
 * const {
 *   showNodeTypes,
 *   filter,
 *   filteredTypes,
 *   handleAddConnection,
 *   handleBack,
 *   handleNodeTypeClick
 * } = useToolbarState({
 *   nodeTypes: allTypes,
 *   onAddNode: (type) => addNeighbor(type, nodeId),
 *   selected: isSelected
 * })
 */
export function useToolbarState({
  nodeTypes,
  onAddNode,
  selected,
}: UseToolbarStateOptions): UseToolbarStateReturn {
  const [showNodeTypes, setShowNodeTypes] = useState(false)
  const [filter, setFilter] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)

  // Close toolbar submenu when selection changes
  useEffect(() => {
    if (!selected) {
      setShowNodeTypes(false)
      setFilter('')
      setSearchFocused(false)
    }
  }, [selected])

  const quickTypes = nodeTypes.slice(0, 4)

  const filteredTypes = filter
    ? nodeTypes.filter((t) => t.label.toLowerCase().includes(filter.toLowerCase()))
    : nodeTypes

  const handleAddConnection = useCallback(() => {
    setShowNodeTypes(true)
  }, [])

  const handleBack = useCallback(() => {
    if (searchFocused || filter) {
      setSearchFocused(false)
      setFilter('')
    } else {
      setShowNodeTypes(false)
    }
  }, [searchFocused, filter])

  const handleNodeTypeClick = useCallback(
    (type: string) => {
      onAddNode(type)
      setShowNodeTypes(false)
      setFilter('')
    },
    [onAddNode]
  )

  return {
    showNodeTypes,
    filter,
    searchFocused,
    quickTypes,
    filteredTypes,
    handleAddConnection,
    handleBack,
    handleNodeTypeClick,
    setFilter,
    setSearchFocused,
    setShowNodeTypes,
  }
}
