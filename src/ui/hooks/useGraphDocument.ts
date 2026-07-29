import { useState, useCallback, useEffect, useRef, useMemo } from 'react'

import {
  DEFAULT_DOC,
  getDefaultDocWithLayout,
  getDemoReferenceDocWithLayout,
  TTheme,
  TGraphDoc,
} from '../../core/graphSchema'
import { hasRemoteShareDocumentUrl } from '../../core/share'
import { CollaborativeDiagramService } from '../../modules/diagram/application/services/CollaborativeDiagramService'
import { documentRegistry } from '../../modules/diagram/application/services/DocumentRegistryService'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { DomainError, DomainErrors } from '../../modules/diagram/domain/shared/DomainError'
import { formatDomainError } from '../../modules/diagram/domain/shared/formatDomainError'
import { Result } from '../../modules/diagram/domain/shared/Result'
import { Container } from '../../modules/diagram/infrastructure/container'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { deleteIndexedDatabase } from '../../modules/diagram/infrastructure/persistence/deleteIndexedDatabase'
import { YjsGraphRepository } from '../../modules/diagram/infrastructure/yjs'

import type {
  AddEdgeCommand,
  AddNodeCommand,
  ChangeNodeTypeCommand,
  CreateGroupWithChildrenCommand,
  GraphCommandOutcome,
  MoveNodeCommand,
  RelabelEdgeCommand,
  RenameNodeCommand,
  ReparentNodeCommand,
  RemoveEdgeCommand,
  RemoveNodesCommand,
  RestyleEdgeCommand,
  SetEdgeHandlesCommand,
  SetNodeDataCommand,
} from '../../modules/diagram/application/protocol'

/**
 * Check if we're running in embedded/exported mode
 * This happens when the app is loaded from a standalone HTML export
 */
function isEmbeddedMode(): boolean {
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

function getCliRuntime() {
  return typeof window !== 'undefined' ? window.__TYPOGRAPH_CLI_RUNTIME__ : undefined
}

/**
 * Check if we're running in a test environment
 */
function isTestEnvironment(): boolean {
  return (
    typeof process !== 'undefined' &&
    (process.env.NODE_ENV === 'test' || process.env.VITEST !== undefined)
  )
}

function isDefaultDemoSeedEnabled(docId: string): boolean {
  if (docId !== 'typograph-main') return false
  return (
    import.meta.env.DEV ||
    import.meta.env.VITE_ENABLE_DEMO_SEED === 'true' ||
    import.meta.env.VITE_ENABLE_DEMO_PLUGINS === 'true'
  )
}

/**
 * Monotonic mount epoch for `useGraphDocument`. A superseded Strict Mode tree must
 * not publish `window.graphService` / Container after a newer mount has taken over
 * (e.g. after a successful `?url=` replace).
 *
 * Only one editor-owning mount should run this hook's lifecycle (Shell). Nested
 * panels must receive doc/callbacks as props — a second hook instance bumps this
 * epoch and breaks Clear Diagrams / replaceDocument rebind.
 */
let graphDocumentPublishEpoch = 0

function shouldUseDemoSeedFromUrl(params: URLSearchParams, docId: string): boolean {
  const demoParam = params.get('demo')?.toLowerCase()
  const modeParam = params.get('mode')?.toLowerCase()
  const docParam = params.get('doc')?.toLowerCase()

  if (demoParam === '0' || demoParam === 'false' || demoParam === 'off') {
    return false
  }

  if (
    demoParam === '1' ||
    demoParam === 'true' ||
    demoParam === 'architecture' ||
    modeParam === 'demo' ||
    docParam === 'typograph-demo'
  ) {
    return true
  }

  return isDefaultDemoSeedEnabled(docId)
}

type NodeMutationPatch = {
  type?: string
  label?: string
  data?: unknown
  position?: { x: number; y: number }
  parentId?: string | null
}

type EdgeMutationPatch = {
  label?: string
  style?: {
    dashed?: boolean
    animated?: boolean
    color?: string
    width?: number
    type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
    arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
  }
  sourceHandle?: string
  targetHandle?: string
}

function getDefinedKeys(patch: object): string[] {
  return Object.entries(patch)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key)
}

function hasExactDefinedKeys(definedKeys: string[], expectedKeys: string[]): boolean {
  if (definedKeys.length !== expectedKeys.length) {
    return false
  }

  const expected = new Set(expectedKeys)
  return definedKeys.every((key) => expected.has(key))
}

type NodeCommandDraft =
  | {
      type: 'RenameNode'
      payload: RenameNodeCommand['payload']
    }
  | {
      type: 'MoveNode'
      payload: MoveNodeCommand['payload']
    }
  | {
      type: 'ReparentNode'
      payload: ReparentNodeCommand['payload']
    }
  | {
      type: 'ChangeNodeType'
      payload: ChangeNodeTypeCommand['payload']
    }
  | {
      type: 'SetNodeData'
      payload: SetNodeDataCommand['payload']
    }

type EdgeCommandDraft =
  | {
      type: 'RelabelEdge'
      payload: RelabelEdgeCommand['payload']
    }
  | {
      type: 'RestyleEdge'
      payload: RestyleEdgeCommand['payload']
    }
  | {
      type: 'SetEdgeHandles'
      payload: SetEdgeHandlesCommand['payload']
    }

function selectNodeCommandDrafts(
  nodeId: string,
  patch: NodeMutationPatch
): NodeCommandDraft[] | null {
  const definedKeys = getDefinedKeys(patch)

  if (hasExactDefinedKeys(definedKeys, ['label']) && patch.label !== undefined) {
    return [{ type: 'RenameNode', payload: { nodeId, label: patch.label } }]
  }

  if (hasExactDefinedKeys(definedKeys, ['position']) && patch.position !== undefined) {
    return [{ type: 'MoveNode', payload: { nodeId, position: patch.position } }]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['parentId', 'position']) &&
    patch.parentId !== undefined &&
    patch.position !== undefined
  ) {
    return [
      {
        type: 'ReparentNode',
        payload: {
          nodeId,
          parentId: patch.parentId,
          position: patch.position,
        },
      },
    ]
  }

  if (hasExactDefinedKeys(definedKeys, ['type']) && patch.type !== undefined) {
    return [{ type: 'ChangeNodeType', payload: { nodeId, type: patch.type } }]
  }

  if (hasExactDefinedKeys(definedKeys, ['data']) && patch.data !== undefined) {
    return [{ type: 'SetNodeData', payload: { nodeId, data: patch.data } }]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['label', 'data']) &&
    patch.label !== undefined &&
    patch.data !== undefined
  ) {
    return [
      { type: 'RenameNode', payload: { nodeId, label: patch.label } },
      { type: 'SetNodeData', payload: { nodeId, data: patch.data } },
    ]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['type', 'data']) &&
    patch.type !== undefined &&
    patch.data !== undefined
  ) {
    return [
      { type: 'ChangeNodeType', payload: { nodeId, type: patch.type } },
      { type: 'SetNodeData', payload: { nodeId, data: patch.data } },
    ]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['position', 'data']) &&
    patch.position !== undefined &&
    patch.data !== undefined
  ) {
    return [
      { type: 'MoveNode', payload: { nodeId, position: patch.position } },
      { type: 'SetNodeData', payload: { nodeId, data: patch.data } },
    ]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['parentId', 'position', 'data']) &&
    patch.parentId !== undefined &&
    patch.position !== undefined &&
    patch.data !== undefined
  ) {
    return [
      {
        type: 'ReparentNode',
        payload: {
          nodeId,
          parentId: patch.parentId,
          position: patch.position,
        },
      },
      { type: 'SetNodeData', payload: { nodeId, data: patch.data } },
    ]
  }

  return null
}

function selectEdgeCommandDrafts(
  edgeId: string,
  patch: EdgeMutationPatch
): EdgeCommandDraft[] | null {
  const definedKeys = getDefinedKeys(patch)

  if (hasExactDefinedKeys(definedKeys, ['label']) && patch.label !== undefined) {
    return [{ type: 'RelabelEdge', payload: { edgeId, label: patch.label } }]
  }

  if (hasExactDefinedKeys(definedKeys, ['style']) && patch.style !== undefined) {
    return [{ type: 'RestyleEdge', payload: { edgeId, style: patch.style } }]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['sourceHandle', 'targetHandle']) &&
    patch.sourceHandle !== undefined &&
    patch.targetHandle !== undefined
  ) {
    return [
      {
        type: 'SetEdgeHandles',
        payload: {
          edgeId,
          sourceHandle: patch.sourceHandle,
          targetHandle: patch.targetHandle,
        },
      },
    ]
  }

  if (
    hasExactDefinedKeys(definedKeys, ['label', 'style']) &&
    patch.label !== undefined &&
    patch.style !== undefined
  ) {
    return [
      { type: 'RelabelEdge', payload: { edgeId, label: patch.label } },
      { type: 'RestyleEdge', payload: { edgeId, style: patch.style } },
    ]
  }

  return null
}

export function useGraphDocument() {
  const [service, setService] = useState<CollaborativeDiagramService | null>(null)
  const [version, setVersion] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const container = useRef(Container.getInstance())
  const serviceRef = useRef<CollaborativeDiagramService | null>(null)
  const repoRef = useRef<YjsGraphRepository | null>(null)
  const serviceSubscriptionRef = useRef<(() => void) | null>(null)
  const isMountedRef = useRef(false)
  const isInitializedRef = useRef(false)
  /** Bumped on effect cleanup so in-flight Strict Mode loadGraph cannot bind late. */
  const loadGenerationRef = useRef(0)
  /** Matches `graphDocumentPublishEpoch` while this mount is the active publisher. */
  const publishEpochRef = useRef(0)
  const docIdRef = useRef('typograph-main')
  const useDemoSeedRef = useRef(false)
  /** True for `?url=` boots that use an in-memory repo (do not touch the library registry). */
  const ephemeralSessionRef = useRef(false)
  const registryTouchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const getSeedDocWithLayout = useCallback(async () => {
    return useDemoSeedRef.current ? getDemoReferenceDocWithLayout() : getDefaultDocWithLayout()
  }, [])
  const getSeedDocWithLayoutRef = useRef(getSeedDocWithLayout)
  getSeedDocWithLayoutRef.current = getSeedDocWithLayout

  const scheduleRegistryTouch = useCallback(() => {
    if (isTestEnvironment() || getCliRuntime() || ephemeralSessionRef.current) return
    const docId = docIdRef.current
    if (!docId) return
    if (registryTouchTimeout.current) {
      clearTimeout(registryTouchTimeout.current)
    }
    registryTouchTimeout.current = setTimeout(() => {
      const title = serviceRef.current?.getDomainDocument()?.title
      documentRegistry.update(docId, {
        lastModified: Date.now(),
        ...(title ? { title } : {}),
      })
    }, 1500)
  }, [])

  // Helper to handle Result and set error state
  const handleResult = useCallback(<T>(result: Result<T, DomainError>): boolean => {
    if (result.isFailure()) {
      setError(formatDomainError(result.getError()))
      return false
    }
    setError(null)
    return true
  }, [])

  const handleCommandOutcome = useCallback((outcome: GraphCommandOutcome): boolean => {
    if (outcome.status === 'rejected') {
      setError(formatDomainError(outcome.error))
      return false
    }
    setError(null)
    return true
  }, [])

  const createCommandMeta = useCallback(
    () => ({
      commandId: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      baseVersion: service?.getVersion() ?? 0,
      actorId: 'ui-local',
      createdAt: new Date().toISOString(),
    }),
    [service]
  )

  const unsubscribeService = useCallback(() => {
    if (serviceSubscriptionRef.current) {
      serviceSubscriptionRef.current()
      serviceSubscriptionRef.current = null
    }
  }, [])

  const disposeCurrentService = useCallback(() => {
    unsubscribeService()
    if (serviceRef.current) {
      serviceRef.current.dispose()
      serviceRef.current = null
    }
  }, [unsubscribeService])

  const bindService = useCallback(
    (
      nextService: CollaborativeDiagramService,
      options?: { claimPublishEpoch?: boolean }
    ): boolean => {
      // Reject unmounted trees. Epoch mismatch usually means a superseded Strict
      // Mode mount — unless this is a user-initiated replace/purge from a still-
      // mounted editor that lost the shared epoch to a nested/stale hook instance.
      if (!isMountedRef.current) {
        return false
      }
      if (publishEpochRef.current !== graphDocumentPublishEpoch) {
        if (!options?.claimPublishEpoch) {
          return false
        }
        publishEpochRef.current = ++graphDocumentPublishEpoch
      }
      unsubscribeService()
      container.current.setDiagramService(nextService)
      serviceRef.current = nextService
      // Publish immediately (also mirrored by the service effect) so seed helpers and
      // share boot do not wait an extra frame for window.graphService.
      if (typeof window !== 'undefined') {
        ;(window as Window & { graphService?: CollaborativeDiagramService }).graphService =
          nextService
      }
      setService(nextService)
      serviceSubscriptionRef.current = nextService.subscribe(() => {
        if (isMountedRef.current) {
          setVersion((v) => v + 1)
        }
        const runtime = getCliRuntime()
        if (runtime?.mode === 'editor' && runtime.persistDocument) {
          runtime.persistDocument(GraphDocumentMapper.toDTO(nextService.getDomainDocument()))
        } else {
          scheduleRegistryTouch()
        }
      })
      return true
    },
    [scheduleRegistryTouch, unsubscribeService]
  )
  const bindServiceRef = useRef(bindService)
  bindServiceRef.current = bindService
  const disposeCurrentServiceRef = useRef(disposeCurrentService)
  disposeCurrentServiceRef.current = disposeCurrentService

  useEffect(() => {
    // Mount-once lifecycle (Strict Mode remount still runs cleanup + this body again).
    if (isInitializedRef.current) return
    isInitializedRef.current = true
    isMountedRef.current = true
    const loadGeneration = ++loadGenerationRef.current
    publishEpochRef.current = ++graphDocumentPublishEpoch

    const loadGraph = async () => {
      try {
        setIsLoading(true)

        // Get Document ID from URL or default
        let docId = 'typograph-main'
        let preferRemoteShare = false
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search)
          const idParam = params.get('doc')
          if (idParam) docId = idParam
          preferRemoteShare = hasRemoteShareDocumentUrl(params)
          // Remote `?url=` sessions must not seed or show the local demo / IndexedDB doc.
          useDemoSeedRef.current = preferRemoteShare
            ? false
            : shouldUseDemoSeedFromUrl(params, docId)
        }

        // Test environment override
        if (isTestEnvironment()) {
          docId = `typograph-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
          useDemoSeedRef.current = false
          preferRemoteShare = false
        }
        docIdRef.current = docId
        ephemeralSessionRef.current = preferRemoteShare

        // Create Yjs repository.
        // Remote share (`?url=`) uses an in-memory repo so IndexedDB local work is
        // neither shown nor overwritten — matches the read-only remote session banner.
        // In test environments, we still use IndexedDB via fake-indexeddb.
        const enablePersistence = !preferRemoteShare && !isTestEnvironment() && !getCliRuntime()
        const repo = new YjsGraphRepository(enablePersistence)

        await repo.initialize(docId)

        // Check if unmounted during async operation
        if (!isMountedRef.current || loadGeneration !== loadGenerationRef.current) {
          repo.dispose()
          return
        }
        repoRef.current = repo

        // Check if repository has existing data (ignored for remote share boots).
        const snapshot = repo.getSnapshot()
        const existingMetadata = repo.getMetadata()
        const hasExistingData =
          !preferRemoteShare &&
          (snapshot.nodes.size > 0 ||
            snapshot.edges.size > 0 ||
            existingMetadata.title !== 'Untitled' ||
            existingMetadata.configuration !== undefined ||
            existingMetadata.typeDependencies !== undefined ||
            existingMetadata.extensions !== undefined)

        let doc: GraphDocument

        if (preferRemoteShare) {
          // Placeholder until `useRemoteDocumentHandlers` replaces with the fetched doc.
          const createResult = GraphDocument.create({
            title: 'Loading shared document…',
            configuration: DEFAULT_DOC.configuration,
          })
          doc = createResult.getValue()
        } else if (hasExistingData) {
          // Load configuration from metadata or fallback to default
          const metadata = existingMetadata
          let configuration: TGraphDoc['configuration'] | undefined = metadata.configuration
          if (!configuration || !configuration.nodeTypes || configuration.nodeTypes.length === 0) {
            const defaultConfiguration = DEFAULT_DOC.configuration
            if (!defaultConfiguration || !defaultConfiguration.nodeTypes) {
              throw new Error('Default configuration missing node types')
            }
            configuration = {
              ...defaultConfiguration,
              ...configuration,
              nodeTypes:
                configuration?.nodeTypes && configuration.nodeTypes.length > 0
                  ? configuration.nodeTypes
                  : defaultConfiguration.nodeTypes,
              quickActionTypes:
                configuration?.quickActionTypes ?? defaultConfiguration.quickActionTypes,
            }

            // Repair stale/partial metadata so future loads are consistent.
            repo.updateMetadata({ configuration })
          }

          // Create document and sync from repository
          const existingInfo = !isTestEnvironment() ? documentRegistry.get(docId) : undefined
          const createResult = GraphDocument.create({
            title: metadata.title || existingInfo?.title || 'Untitled',
            configuration,
            typeDependencies: metadata.typeDependencies,
            extensions: metadata.extensions,
          })
          doc = createResult.getValue()

          // Register in registry if missing (Discovery/Import case)
          if (!isTestEnvironment()) {
            const existingInfo = documentRegistry.get(docId)
            if (!existingInfo) {
              documentRegistry.register({
                id: docId,
                title: doc.title,
                lastModified: Date.now(),
              })
            } else {
              // Sync cached metadata
              documentRegistry.update(docId, { title: doc.title, lastModified: Date.now() })
            }
          }
        } else if (isEmbeddedMode()) {
          // Load from embedded data
          const embeddedDoc = getEmbeddedDiagram()
          if (embeddedDoc) {
            doc = GraphDocumentMapper.toDomain(embeddedDoc)
          } else {
            // Fallback to default
            const defaultDTO = await getSeedDocWithLayoutRef.current()
            doc = GraphDocumentMapper.toDomain(defaultDTO)
          }
        } else {
          // Create default document with simple setup
          const defaultDTO = await getSeedDocWithLayoutRef.current()
          const existingInfo = !isTestEnvironment() ? documentRegistry.get(docId) : undefined
          const seededDTO = {
            ...defaultDTO,
            title: existingInfo?.title ?? defaultDTO.title,
          }
          doc = GraphDocumentMapper.toDomain(seededDTO)

          // Auto-register new/default doc
          if (!isTestEnvironment()) {
            const existingInfo = documentRegistry.get(docId)
            if (!existingInfo) {
              documentRegistry.register({
                id: docId,
                title: doc.title,
                lastModified: Date.now(),
              })
            } else {
              documentRegistry.update(docId, { title: doc.title, lastModified: Date.now() })
            }
          }
        }

        // Check if unmounted / superseded during async seed work
        if (!isMountedRef.current || loadGeneration !== loadGenerationRef.current) {
          repo.dispose()
          return
        }

        // Create collaborative service (handles repository connection internally)
        const newService = new CollaborativeDiagramService(doc)
        newService.connect(repo, { migrateExistingState: !hasExistingData })

        // Re-check after connect: Strict Mode may have remounted and a live tree may
        // already have replaced this placeholder via ?url= boot.
        if (!isMountedRef.current || loadGeneration !== loadGenerationRef.current) {
          newService.dispose()
          repo.dispose()
          return
        }

        if (!bindServiceRef.current(newService)) {
          newService.dispose()
          repo.dispose()
          return
        }

        setIsLoading(false)
      } catch (err) {
        console.error('Failed to load graph:', err)
        if (isMountedRef.current && loadGeneration === loadGenerationRef.current) {
          setError(err instanceof Error ? err.message : 'Failed to load graph')
          setIsLoading(false)
        }
      }
    }

    void loadGraph()

    // Cleanup on unmount
    return () => {
      loadGenerationRef.current += 1
      isMountedRef.current = false
      isInitializedRef.current = false
      disposeCurrentServiceRef.current()
      if (repoRef.current) {
        repoRef.current.dispose()
        repoRef.current = null
      }
      if (registryTouchTimeout.current) {
        clearTimeout(registryTouchTimeout.current)
      }
    }
    // Intentionally mount-once: bind/dispose/seed accessors are read via refs.
  }, [])

  // Expose the live editor service for E2E / debugging. Always follow React state so
  // the global cannot stick on a superseded placeholder after ?url= replace.
  useEffect(() => {
    if (typeof window === 'undefined' || !service) return
    ;(window as Window & { graphService?: CollaborativeDiagramService }).graphService = service
  }, [service])

  // Get domain document for backward compatibility
  // Memoize to prevent infinite loops in consumers (like Shell) that depend on doc reference
  const doc = useMemo(() => {
    return service?.getDomainDocument() ?? null
  }, [service])

  const addNode = useCallback(
    (nodeProps: {
      id?: string
      position: { x: number; y: number }
      data?: Record<string, unknown>
      type?: string
      label?: string
    }): boolean => {
      if (!service) return false
      const command: AddNodeCommand = {
        ...createCommandMeta(),
        type: 'AddNode',
        payload: nodeProps,
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const renameNode = useCallback(
    (id: string, label: string): boolean => {
      if (!service) return false
      const command: RenameNodeCommand = {
        ...createCommandMeta(),
        type: 'RenameNode',
        payload: {
          nodeId: id,
          label,
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const moveNode = useCallback(
    (id: string, x: number, y: number): boolean => {
      if (!service) return false
      const command: MoveNodeCommand = {
        ...createCommandMeta(),
        type: 'MoveNode',
        payload: {
          nodeId: id,
          position: { x, y },
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const reparentNode = useCallback(
    (id: string, parentId: string | null, position: { x: number; y: number }): boolean => {
      if (!service) return false
      const command: ReparentNodeCommand = {
        ...createCommandMeta(),
        type: 'ReparentNode',
        payload: {
          nodeId: id,
          parentId,
          position,
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const changeNodeType = useCallback(
    (id: string, type: string): boolean => {
      if (!service) return false
      const command: ChangeNodeTypeCommand = {
        ...createCommandMeta(),
        type: 'ChangeNodeType',
        payload: {
          nodeId: id,
          type,
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const setNodeData = useCallback(
    (id: string, data: unknown): boolean => {
      if (!service) return false
      const command: SetNodeDataCommand = {
        ...createCommandMeta(),
        type: 'SetNodeData',
        payload: {
          nodeId: id,
          data,
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const removeNode = useCallback(
    (id: string): boolean => {
      if (!service) return false
      const command: RemoveNodesCommand = {
        ...createCommandMeta(),
        type: 'RemoveNodes',
        payload: { nodeIds: [id] },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const removeNodes = useCallback(
    (ids: string[]): boolean => {
      if (!service) return false
      const command: RemoveNodesCommand = {
        ...createCommandMeta(),
        type: 'RemoveNodes',
        payload: { nodeIds: ids },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const updateNode = useCallback(
    (id: string, patch: NodeMutationPatch): boolean => {
      if (!service) return false
      const drafts = selectNodeCommandDrafts(id, patch)
      if (!drafts) {
        const patchKeys = getDefinedKeys(patch)
        const readablePatchKeys = patchKeys.length > 0 ? patchKeys.join(', ') : 'none'
        const error = DomainErrors.customValidation(
          `Unsupported node patch shape. Allowed operations must map to explicit use cases. Received keys: ${readablePatchKeys}`
        )
        setError(formatDomainError(error))
        return false
      }

      for (const draft of drafts) {
        if (draft.type === 'RenameNode') {
          if (!renameNode(id, draft.payload.label)) return false
        } else if (draft.type === 'MoveNode') {
          if (!moveNode(id, draft.payload.position.x, draft.payload.position.y)) return false
        } else if (draft.type === 'ReparentNode') {
          if (!reparentNode(id, draft.payload.parentId, draft.payload.position)) return false
        } else if (draft.type === 'ChangeNodeType') {
          if (!changeNodeType(id, draft.payload.type)) return false
        } else {
          if (!setNodeData(id, draft.payload.data)) return false
        }
      }

      return true
    },
    [service, renameNode, moveNode, reparentNode, changeNodeType, setNodeData]
  )

  const batchUpdateNodes = useCallback(
    (
      updates: Array<{
        nodeId: string
        patch: {
          label?: string
          data?: unknown
          position?: { x: number; y: number }
          parentId?: string | null
        }
      }>
    ): boolean => {
      if (!service) return false
      const result = service.batchUpdateNodes(updates)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const createGroupWithChildren = useCallback(
    (
      groupProps: {
        id: string
        position: { x: number; y: number }
        data?: unknown
        type?: string
        label?: string
        parentId?: string
      },
      childUpdates: Array<{
        nodeId: string
        position: { x: number; y: number }
      }>
    ): boolean => {
      if (!service) return false
      const command: CreateGroupWithChildrenCommand = {
        ...createCommandMeta(),
        type: 'CreateGroupWithChildren',
        payload: {
          groupProps,
          childUpdates,
        },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const updateTitle = useCallback(
    (title: string): void => {
      if (!service) return
      service.updateTitle(title)
      if (!isTestEnvironment()) {
        const docId = docIdRef.current
        if (docId) {
          documentRegistry.update(docId, { title, lastModified: Date.now() })
        }
      }
    },
    [service]
  )

  const save = useCallback(async () => {
    // With CRDT/IndexedDB, data is auto-persisted
    // This is kept for UI feedback (e.g., showing "saved" indicator)
    setIsSaving(true)
    await new Promise((resolve) => setTimeout(resolve, 100)) // Brief delay for UX
    setIsSaving(false)
    return true
  }, [])

  const undo = useCallback((): boolean => {
    return service?.undo() ?? false
  }, [service])

  const redo = useCallback((): boolean => {
    return service?.redo() ?? false
  }, [service])

  const jumpTo = useCallback(
    (index: number): boolean => {
      return service?.jumpTo(index) ?? false
    },
    [service]
  )

  const addEdge = useCallback(
    (source: string, target: string): boolean => {
      if (!service) return false
      const command: AddEdgeCommand = {
        ...createCommandMeta(),
        type: 'AddEdge',
        payload: { source, target },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const removeEdge = useCallback(
    (edgeId: string): boolean => {
      if (!service) return false
      const command: RemoveEdgeCommand = {
        ...createCommandMeta(),
        type: 'RemoveEdge',
        payload: { edgeId },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const relabelEdge = useCallback(
    (edgeId: string, label: string): boolean => {
      if (!service) return false
      const command: RelabelEdgeCommand = {
        ...createCommandMeta(),
        type: 'RelabelEdge',
        payload: { edgeId, label },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const restyleEdge = useCallback(
    (
      edgeId: string,
      style: {
        dashed?: boolean
        animated?: boolean
        color?: string
        width?: number
        type?: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
        arrowDirection?: 'to-target' | 'to-source' | 'both' | 'none'
      }
    ): boolean => {
      if (!service) return false
      const command: RestyleEdgeCommand = {
        ...createCommandMeta(),
        type: 'RestyleEdge',
        payload: { edgeId, style },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const setEdgeHandles = useCallback(
    (edgeId: string, sourceHandle: string, targetHandle: string): boolean => {
      if (!service) return false
      const command: SetEdgeHandlesCommand = {
        ...createCommandMeta(),
        type: 'SetEdgeHandles',
        payload: { edgeId, sourceHandle, targetHandle },
      }
      const outcome = service.executeGraphCommand(command)
      return handleCommandOutcome(outcome)
    },
    [service, createCommandMeta, handleCommandOutcome]
  )

  const updateEdge = useCallback(
    (edgeId: string, patch: EdgeMutationPatch): boolean => {
      if (!service) return false
      const drafts = selectEdgeCommandDrafts(edgeId, patch)
      if (!drafts) {
        const patchKeys = getDefinedKeys(patch)
        const readablePatchKeys = patchKeys.length > 0 ? patchKeys.join(', ') : 'none'
        const error = DomainErrors.customValidation(
          `Unsupported edge patch shape. Allowed operations must map to explicit use cases. Received keys: ${readablePatchKeys}`
        )
        setError(formatDomainError(error))
        return false
      }

      for (const draft of drafts) {
        if (draft.type === 'RelabelEdge') {
          if (!relabelEdge(edgeId, draft.payload.label)) return false
        } else if (draft.type === 'RestyleEdge') {
          if (!restyleEdge(edgeId, draft.payload.style)) return false
        } else {
          if (!setEdgeHandles(edgeId, draft.payload.sourceHandle, draft.payload.targetHandle)) {
            return false
          }
        }
      }

      return true
    },
    [service, relabelEdge, restyleEdge, setEdgeHandles]
  )

  const updateConfiguration = useCallback(
    (config: unknown): boolean => {
      if (!service) return false
      const result = service.updateConfiguration(config)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const updateTheme = useCallback(
    (theme: TTheme) => {
      service?.updateTheme(theme)
    },
    [service]
  )

  const applyLayout = useCallback(
    (
      positions: { nodeId: string; x: number; y: number }[],
      edgeUpdates: Record<
        string,
        {
          sourceHandle: string
          targetHandle: string
          pathType: 'default' | 'straight' | 'step' | 'smoothstep' | 'bezier'
        }
      >
    ): boolean => {
      if (!service) return false

      const result = service.applyLayout(positions, edgeUpdates)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const replaceDocument = useCallback(
    async (newDoc: GraphDocument): Promise<{ ok: true } | { ok: false; error: string }> => {
      const currentService = serviceRef.current
      if (!currentService) {
        const message = 'No active diagram to replace'
        setError(message)
        return { ok: false, error: message }
      }

      setIsSaving(true)
      setError(null)

      // Keep current repository (same doc id), replace content atomically.
      const repo = currentService.getRepository()
      if (!repo) {
        const message = 'No repository connected'
        setError(message)
        setIsSaving(false)
        return { ok: false, error: message }
      }

      disposeCurrentService()
      const newService = new CollaborativeDiagramService(newDoc)
      newService.connect(repo, { overwrite: true })
      // Claim epoch: overwrite already landed on the shared repo; failing rebind
      // would leave the UI on a disposed service while refresh shows the import.
      if (!bindService(newService, { claimPublishEpoch: true })) {
        newService.dispose()
        const message = 'Editor unmounted while replacing document'
        setError(message)
        setIsSaving(false)
        return { ok: false, error: message }
      }

      const runtime = getCliRuntime()
      if (runtime?.mode === 'editor' && runtime.persistDocument) {
        runtime.persistDocument(GraphDocumentMapper.toDTO(newDoc))
      } else if (!isTestEnvironment() && !ephemeralSessionRef.current) {
        const docId = docIdRef.current
        documentRegistry.update(docId, { title: newDoc.title, lastModified: Date.now() })
      }

      setIsSaving(false)
      return { ok: true }
    },
    [bindService, disposeCurrentService]
  )

  const purgeAndReset = useCallback(async (): Promise<
    { ok: true } | { ok: false; error: string }
  > => {
    setIsSaving(true)
    setError(null)

    try {
      // Dispose old service and repo (await IndexedDB close before delete)
      disposeCurrentService()
      if (repoRef.current) {
        await Promise.resolve(repoRef.current.dispose())
        repoRef.current = null
      }

      // Delete the IndexedDB database to truly clear all data
      const dbName = docIdRef.current || 'typograph-main'
      await deleteIndexedDatabase(dbName)

      // Create fresh repo with the SAME ID (now the DB is cleared)
      const repo = new YjsGraphRepository(true)
      await repo.initialize(dbName)
      repoRef.current = repo

      // Create a fresh baseline document from the active seed mode.
      const defaultDTO = await getSeedDocWithLayout()
      const defaultDoc = GraphDocumentMapper.toDomain(defaultDTO)

      const newService = new CollaborativeDiagramService(defaultDoc)
      newService.connect(repo, { migrateExistingState: true })

      if (!bindService(newService, { claimPublishEpoch: true })) {
        newService.dispose()
        await Promise.resolve(repo.dispose())
        repoRef.current = null
        const message = 'Editor unmounted while resetting document'
        setError(message)
        setIsSaving(false)
        return { ok: false, error: message }
      }

      if (!isTestEnvironment()) {
        const existingInfo = documentRegistry.get(dbName)
        if (!existingInfo) {
          documentRegistry.register({
            id: dbName,
            title: defaultDoc.title,
            lastModified: Date.now(),
          })
        } else {
          documentRegistry.update(dbName, { title: defaultDoc.title, lastModified: Date.now() })
        }
      }

      setIsSaving(false)
      return { ok: true }
    } catch (err) {
      console.error('Failed to purge and reset:', err)
      const message = err instanceof Error ? err.message : 'Failed to reset'
      setError(message)
      setIsSaving(false)
      return { ok: false, error: message }
    }
  }, [bindService, disposeCurrentService, getSeedDocWithLayout])

  return {
    doc,
    service,
    version,
    nodes: doc ? doc.nodes : [],
    edges: doc ? doc.edges : [],
    addNode,
    addEdge,
    removeEdge,
    relabelEdge,
    restyleEdge,
    setEdgeHandles,
    updateEdge,
    renameNode,
    changeNodeType,
    reparentNode,
    setNodeData,
    moveNode,
    removeNode,
    removeNodes,
    updateNode,
    batchUpdateNodes,
    createGroupWithChildren,
    updateTitle,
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
