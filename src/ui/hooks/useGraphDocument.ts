import { useState, useCallback, useEffect, useRef } from 'react'

import { getDefaultDocWithLayout, TTheme } from '../../core/graphSchema'
import { LoadGraphUseCase } from '../../modules/diagram/application/useCases/LoadGraph/LoadGraphUseCase'
import { SaveDiagramUseCase } from '../../modules/diagram/application/useCases/SaveDiagram/SaveDiagramUseCase'
import { Edge } from '../../modules/diagram/domain/models/Edge'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { Node } from '../../modules/diagram/domain/models/Node'
import { NodeData } from '../../modules/diagram/domain/models/NodeData'
import { Position } from '../../modules/diagram/domain/models/Position'
import { DomainError } from '../../modules/diagram/domain/shared/DomainError'
import { NodeId, EdgeId } from '../../modules/diagram/domain/shared/EntityId'
import { Container } from '../../modules/diagram/infrastructure/container'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'

/**
 * Check if we're running in embedded/exported mode
 * This happens when the app is loaded from a standalone HTML export
 */
function isEmbeddedMode(): boolean {
  // Check both window property and global constant
  return (
    (typeof window !== 'undefined' &&
      window.__EMBEDDED_DIAGRAM__ !== undefined &&
      window.__EMBEDDED_DIAGRAM__ !== null) ||
    (typeof __EMBEDDED_DIAGRAM__ !== 'undefined' && __EMBEDDED_DIAGRAM__ !== null)
  )
}

/**
 * Get embedded diagram data if available
 */
function getEmbeddedDiagram() {
  if (typeof window !== 'undefined' && window.__EMBEDDED_DIAGRAM__) {
    return window.__EMBEDDED_DIAGRAM__
  }
  if (typeof __EMBEDDED_DIAGRAM__ !== 'undefined' && __EMBEDDED_DIAGRAM__ !== null) {
    return __EMBEDDED_DIAGRAM__
  }
  return null
}

/**
 * Seed localStorage with embedded diagram data on first load
 * This allows users to edit the diagram after opening the standalone HTML
 */
function seedLocalStorageFromEmbedded(): boolean {
  const STORAGE_KEY = 'diagram-manager.doc'

  if (!isEmbeddedMode()) {
    return false
  }

  // Only seed if localStorage is empty
  const existingData = localStorage.getItem(STORAGE_KEY)
  if (existingData) {
    return false
  }

  const embeddedDoc = getEmbeddedDiagram()
  if (!embeddedDoc) {
    return false
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(embeddedDoc))
    console.info('Seeded localStorage from embedded diagram data')
    return true
  } catch (error) {
    console.error('Failed to seed localStorage from embedded data:', error)
    return false
  }
}

// Helper to format DomainError for display
function formatDomainError(error: DomainError): string {
  switch (error.type) {
    case 'validation/empty-field':
      return `${error.field} is required`
    case 'validation/too-long':
      return `${error.field} is too long (max: ${error.maxLength})`
    case 'validation/too-short':
      return `${error.field} is too short (min: ${error.minLength})`
    case 'validation/invalid-format':
      return `${error.field} has invalid format`
    case 'validation/out-of-range':
      return `${error.field} is out of range (${error.min}-${error.max})`
    case 'validation/invalid-color':
      return `Invalid color: ${error.value}`
    case 'validation/custom':
      return error.message
    case 'not-found/node':
      return `Node not found: ${error.nodeId}`
    case 'not-found/edge':
      return `Edge not found: ${error.edgeId}`
    case 'not-found/graph':
      return `Graph not found: ${error.graphId}`
    case 'not-found/user':
      return `User not found: ${error.userId}`
    case 'conflict/node-already-exists':
      return `Node already exists: ${error.nodeId}`
    case 'conflict/edge-already-exists':
      return `Edge already exists: ${error.edgeId}`
    case 'conflict/duplicate-label':
      return `Duplicate label: ${error.label}`
    case 'invariant/cannot-delete-connected-node':
      return `Cannot delete node with ${error.edgeCount} connections`
    case 'invariant/invalid-state-transition':
      return `Invalid state transition from ${error.from} to ${error.to}`
    case 'invariant/graph-must-have-title':
      return 'Graph must have a title'
    case 'invariant/cannot-undo':
      return `Cannot undo: ${error.reason}`
    case 'invariant/empty-diagram':
      return 'Cannot save an empty diagram'
    case 'invariant/internal-error':
      return error.message
    case 'persistence/save-failed':
      return `Failed to save: ${error.reason}`
    case 'persistence/load-failed':
      return `Failed to load: ${error.reason}`
    case 'persistence/corrupted-data':
      return `Data is corrupted: ${error.details}`
    case 'persistence/deserialization-failed':
      return `Invalid data format: ${error.details}`
    case 'authorization/user-not-owner':
      return 'You do not have permission to perform this action'
    case 'authorization/permission-denied':
      return `Permission denied for ${error.action} on ${error.resource}`
    default:
      // This should never happen as all error types are covered above
      return 'An unexpected error occurred. Please try again.'
  }
}

export function useGraphDocument() {
  const [doc, setDoc] = useState<GraphDocument | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const container = useRef(Container.getInstance())
  const saveUseCase = useRef(new SaveDiagramUseCase(container.current.getGraphRepository()))
  const loadUseCase = useRef(new LoadGraphUseCase(container.current.getGraphRepository()))

  const loadGraph = useCallback(async () => {
    setIsLoading(true)

    // Seed localStorage from embedded data if in embedded mode
    seedLocalStorageFromEmbedded()

    const result = await loadUseCase.current.execute({ graphId: 'current' })

    if (result.isSuccess()) {
      setDoc(result.getValue())
    } else {
      // If load fails (e.g. 404), create default with demo nodes and layout
      const defaultDTO = await getDefaultDocWithLayout()
      const defaultDoc = GraphDocumentMapper.toDomain(defaultDTO)
      setDoc(defaultDoc)
    }
    setIsLoading(false)
    setVersion((v) => v + 1)
  }, []) // Empty dependency array since we only use refs and setState functions

  useEffect(() => {
    void loadGraph()
  }, [loadGraph])

  const forceUpdate = () => setVersion((v) => v + 1)

  const addNode = useCallback(
    (nodeProps: any) => {
      if (!doc) return

      const posRes = Position.create(nodeProps.position.x, nodeProps.position.y)
      const nodeRes = Node.create({
        ...nodeProps,
        position: posRes.isSuccess() ? posRes.getValue() : Position.create(0, 0).getValue(),
        data: NodeData.fromRaw(nodeProps.data),
      })

      if (nodeRes.isSuccess()) {
        doc.addNode(nodeRes.getValue())
        forceUpdate()
      }
    },
    [doc]
  )

  const moveNode = useCallback(
    (id: string, x: number, y: number) => {
      if (!doc) return

      const nodeIdRes = NodeId.fromString(id)
      if (nodeIdRes.isSuccess()) {
        doc.moveNode(nodeIdRes.getValue(), { x, y })
        forceUpdate()
      }
    },
    [doc]
  )

  const removeNode = useCallback(
    (id: string) => {
      if (!doc) return
      const nodeIdRes = NodeId.fromString(id)
      if (nodeIdRes.isSuccess()) {
        doc.removeNode(nodeIdRes.getValue())
        forceUpdate()
      }
    },
    [doc]
  )

  const removeNodes = useCallback(
    (ids: string[]) => {
      if (!doc) return
      doc.removeNodes(ids)
      forceUpdate()
    },
    [doc]
  )

  const updateNode = useCallback(
    (id: string, patch: any) => {
      if (!doc) return
      doc.updateNode(id, patch)
      forceUpdate()
    },
    [doc]
  )

  const save = useCallback(async () => {
    if (!doc) return false
    setIsSaving(true)
    setError(null)

    const result = await saveUseCase.current.execute({ document: doc })

    setIsSaving(false)

    if (result.isFailure()) {
      setError(formatDomainError(result.getError()))
      return false
    }
    return true
  }, [doc])

  const undo = useCallback(() => {
    if (!doc) return
    const result = doc.undo()
    if (result.isSuccess()) {
      forceUpdate()
    }
  }, [doc])

  const redo = useCallback(() => {
    if (!doc) return
    const result = doc.redo()
    if (result.isSuccess()) {
      forceUpdate()
    }
  }, [doc])

  const jumpTo = useCallback(
    (index: number) => {
      if (!doc) return
      const result = doc.jumpTo(index)
      if (result.isSuccess()) {
        forceUpdate()
      }
    },
    [doc]
  )

  const addEdge = useCallback(
    (source: string, target: string) => {
      if (!doc) return

      const edgeIdRes = EdgeId.create() // Use EdgeId.create() directly? Wait, checked imports. EdgeId is exported.

      const sourceRes = NodeId.fromString(source)
      const targetRes = NodeId.fromString(target)

      if (sourceRes.isSuccess() && targetRes.isSuccess()) {
        const edge = new Edge(
          edgeIdRes, // Variable name in view_file was edgeId. I should stick to that naming or change it?
          source,
          target
        )
        doc.addEdge(edge)
        forceUpdate()
      }
    },
    [doc]
  )

  const removeEdge = useCallback(
    (edgeId: string) => {
      if (!doc) return
      const result = doc.removeEdge({ toString: () => edgeId })
      if (result.isSuccess()) {
        forceUpdate()
      }
    },
    [doc]
  )

  const updateEdge = useCallback(
    (
      edgeId: string,
      patch: {
        label?: string
        style?: { dashed?: boolean; animated?: boolean; color?: string; width?: number }
      }
    ) => {
      if (!doc) return
      const result = doc.updateEdge(edgeId, patch)
      if (result.isSuccess()) {
        forceUpdate()
      }
    },
    [doc]
  )

  const updateConfiguration = useCallback(
    (config: any) => {
      if (!doc) return
      doc.updateConfiguration(config)
      forceUpdate()
    },
    [doc]
  )

  const updateTheme = useCallback(
    (theme: TTheme) => {
      if (!doc) return
      doc.theme = theme
      forceUpdate()
    },
    [doc, forceUpdate]
  )

  const applyLayout = useCallback(
    (positions: { nodeId: string; x: number; y: number }[]) => {
      if (!doc) return
      doc.applyLayout(positions)
      forceUpdate()
    },
    [doc]
  )

  const replaceDocument = useCallback(async (newDoc: GraphDocument) => {
    setIsSaving(true)
    setError(null)

    const saveResult = await saveUseCase.current.execute({ document: newDoc })

    if (saveResult.isFailure()) {
      setError(formatDomainError(saveResult.getError()))
      setIsSaving(false)
      return false
    }

    // Reload from repository to ensure consistency
    const loadResult = await loadUseCase.current.execute({ graphId: 'current' })

    if (loadResult.isSuccess()) {
      setDoc(loadResult.getValue())
      setVersion((v) => v + 1)
    } else {
      setError(formatDomainError(loadResult.getError()))
    }

    setIsSaving(false)
    return saveResult.isSuccess() && loadResult.isSuccess()
  }, [])

  const purgeAndReset = useCallback(async () => {
    setIsSaving(true)
    setError(null)

    const deleteResult = await container.current.getGraphRepository().delete('current')

    if (deleteResult.isFailure()) {
      setError(formatDomainError(deleteResult.getError()))
      setIsSaving(false)
      return false
    }

    // Create a fresh default document
    const defaultDTO = await getDefaultDocWithLayout()
    const defaultDoc = GraphDocumentMapper.toDomain(defaultDTO)
    setDoc(defaultDoc)
    setVersion((v) => v + 1)
    setIsSaving(false)
    return true
  }, [])

  return {
    doc,
    version,
    nodes: doc ? doc.nodes : [],
    edges: doc ? doc.edges : [],
    addNode,
    addEdge,
    removeEdge,
    updateEdge,
    moveNode,
    removeNode,
    removeNodes,
    updateNode,
    updateConfiguration,
    updateTheme,
    applyLayout,
    save,
    undo,
    redo,
    jumpTo,
    replaceDocument,
    purgeAndReset,
    error,
    isSaving,
    isLoading,
  }
}
