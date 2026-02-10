import { useState, useCallback, useEffect, useRef, useMemo } from 'react'

import {
  DEFAULT_DOC,
  getDefaultDocWithLayout,
  getDemoReferenceDocWithLayout,
  TTheme,
  TGraphDoc,
} from '../../core/graphSchema'
import { CollaborativeDiagramService } from '../../modules/diagram/application/services/CollaborativeDiagramService'
import { documentRegistry } from '../../modules/diagram/application/services/DocumentRegistryService'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { DomainError } from '../../modules/diagram/domain/shared/DomainError'
import { formatDomainError } from '../../modules/diagram/domain/shared/formatDomainError'
import { Result } from '../../modules/diagram/domain/shared/Result'
import { Container } from '../../modules/diagram/infrastructure/container'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { YjsGraphRepository } from '../../modules/diagram/infrastructure/yjs'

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
  const docIdRef = useRef('typograph-main')
  const useDemoSeedRef = useRef(false)
  const registryTouchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  const getSeedDocWithLayout = useCallback(async () => {
    return useDemoSeedRef.current ? getDemoReferenceDocWithLayout() : getDefaultDocWithLayout()
  }, [])

  const scheduleRegistryTouch = useCallback(() => {
    if (isTestEnvironment()) return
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
    (nextService: CollaborativeDiagramService) => {
      unsubscribeService()
      container.current.setDiagramService(nextService)
      serviceRef.current = nextService
      setService(nextService)
      serviceSubscriptionRef.current = nextService.subscribe(() => {
        if (isMountedRef.current) {
          setVersion((v) => v + 1)
        }
        scheduleRegistryTouch()
      })
    },
    [scheduleRegistryTouch, unsubscribeService]
  )

  useEffect(() => {
    // Prevent double initialization in React 18 StrictMode
    if (isInitializedRef.current) return
    isInitializedRef.current = true
    isMountedRef.current = true

    const loadGraph = async () => {
      try {
        setIsLoading(true)

        // Get Document ID from URL or default
        let docId = 'typograph-main'
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search)
          const idParam = params.get('doc')
          if (idParam) docId = idParam
          useDemoSeedRef.current = shouldUseDemoSeedFromUrl(params, docId)
        }

        // Test environment override
        if (isTestEnvironment()) {
          docId = `typograph-test-${Date.now()}-${Math.random().toString(36).slice(2)}`
          useDemoSeedRef.current = false
        }
        docIdRef.current = docId

        // Create Yjs repository
        // In test environments, we still use IndexedDB via fake-indexeddb
        const repo = new YjsGraphRepository(!isTestEnvironment())

        await repo.initialize(docId)

        // Check if unmounted during async operation
        if (!isMountedRef.current) {
          repo.dispose()
          return
        }
        repoRef.current = repo

        // Check if repository has existing data
        const snapshot = repo.getSnapshot()
        const hasExistingData = snapshot.nodes.size > 0

        let doc: GraphDocument

        if (hasExistingData) {
          // Load configuration from metadata or fallback to default
          const metadata = repo.getMetadata()
          let configuration: TGraphDoc['configuration'] | undefined = metadata.configuration as
            | TGraphDoc['configuration']
            | undefined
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
            repo.updateMetadata({ configuration: configuration as Record<string, unknown> })
          }

          // Create document and sync from repository
          const existingInfo = !isTestEnvironment() ? documentRegistry.get(docId) : undefined
          const createResult = GraphDocument.create({
            title: repo.getMetadata().title || existingInfo?.title || 'Untitled',
            configuration,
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
            const defaultDTO = await getSeedDocWithLayout()
            doc = GraphDocumentMapper.toDomain(defaultDTO)
          }
        } else {
          // Create default document with simple setup
          const defaultDTO = await getSeedDocWithLayout()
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

        // Check if unmounted during async operation
        if (!isMountedRef.current) {
          repo.dispose()
          return
        }

        // Create collaborative service (handles repository connection internally)
        const newService = new CollaborativeDiagramService(doc)
        newService.connect(repo, { migrateExistingState: !hasExistingData })

        // Check if unmounted during async operation
        if (!isMountedRef.current) {
          newService.dispose()
          repo.dispose()
          return
        }

        bindService(newService)

        setIsLoading(false)
      } catch (err) {
        console.error('Failed to load graph:', err)
        if (isMountedRef.current) {
          setError(err instanceof Error ? err.message : 'Failed to load graph')
          setIsLoading(false)
        }
      }
    }

    void loadGraph()

    // Cleanup on unmount
    return () => {
      isMountedRef.current = false
      isInitializedRef.current = false
      disposeCurrentService()
      if (repoRef.current) {
        repoRef.current.dispose()
        repoRef.current = null
      }
      if (registryTouchTimeout.current) {
        clearTimeout(registryTouchTimeout.current)
      }
    }
  }, [bindService, disposeCurrentService, getSeedDocWithLayout]) // Empty lifecycle guarded by isInitializedRef

  // Expose service for E2E coverage and debugging
  useEffect(() => {
    if (service && typeof window !== 'undefined') {
      // Extending window for E2E test access
      ;(window as Window & { graphService?: CollaborativeDiagramService }).graphService = service
    }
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
      const result = service.addNode(nodeProps)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const moveNode = useCallback(
    (id: string, x: number, y: number): boolean => {
      if (!service) return false
      const result = service.moveNode(id, x, y)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const removeNode = useCallback(
    (id: string): boolean => {
      if (!service) return false
      const result = service.removeNode(id)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const removeNodes = useCallback(
    (ids: string[]): boolean => {
      if (!service) return false
      const result = service.removeNodes(ids)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const updateNode = useCallback(
    (
      id: string,
      patch: {
        type?: string
        label?: string
        data?: unknown
        position?: { x: number; y: number }
        parentId?: string | null
      }
    ): boolean => {
      if (!service) return false
      const result = service.updateNode(id, patch)
      return handleResult(result)
    },
    [service, handleResult]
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
      const result = service.createGroupWithChildren(groupProps, childUpdates)
      return handleResult(result)
    },
    [service, handleResult]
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
      const result = service.addEdge(source, target)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const removeEdge = useCallback(
    (edgeId: string): boolean => {
      if (!service) return false
      const result = service.removeEdge(edgeId)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const updateEdge = useCallback(
    (
      edgeId: string,
      patch: {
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
    ): boolean => {
      if (!service) return false
      const result = service.updateEdge(edgeId, patch)
      return handleResult(result)
    },
    [service, handleResult]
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
      edgeUpdates?: Record<string, { sourceHandle: string; targetHandle: string }>
    ): boolean => {
      if (!service) return false

      const result = service.applyLayout(positions, edgeUpdates)
      return handleResult(result)
    },
    [service, handleResult]
  )

  const replaceDocument = useCallback(
    async (newDoc: GraphDocument): Promise<boolean> => {
      const currentService = serviceRef.current
      if (!currentService) return false

      setIsSaving(true)
      setError(null)

      // Keep current repository (same doc id), replace content atomically.
      const repo = currentService.getRepository()
      if (!repo) {
        setError('No repository connected')
        setIsSaving(false)
        return false
      }

      disposeCurrentService()
      const newService = new CollaborativeDiagramService(newDoc)
      newService.connect(repo, { overwrite: true })
      bindService(newService)

      if (!isTestEnvironment()) {
        const docId = docIdRef.current
        documentRegistry.update(docId, { title: newDoc.title, lastModified: Date.now() })
      }

      setIsSaving(false)
      return true
    },
    [bindService, disposeCurrentService]
  )

  const purgeAndReset = useCallback(async (): Promise<boolean> => {
    setIsSaving(true)
    setError(null)

    try {
      // Dispose old service and repo
      disposeCurrentService()
      if (repoRef.current) {
        repoRef.current.dispose()
        repoRef.current = null
      }

      // Delete the IndexedDB database to truly clear all data
      const dbName = docIdRef.current || 'typograph-main'
      await new Promise<void>((resolve, reject) => {
        const deleteRequest = indexedDB.deleteDatabase(dbName)
        deleteRequest.onsuccess = () => resolve()
        deleteRequest.onerror = () => reject(new Error(String(deleteRequest.error)))
        deleteRequest.onblocked = () => {
          reject(new Error('IndexedDB delete blocked - database in use'))
        }
      })

      // Create fresh repo with the SAME ID (now the DB is cleared)
      const repo = new YjsGraphRepository(true)
      await repo.initialize(dbName)
      repoRef.current = repo

      // Create a fresh baseline document from the active seed mode.
      const defaultDTO = await getSeedDocWithLayout()
      const defaultDoc = GraphDocumentMapper.toDomain(defaultDTO)

      const newService = new CollaborativeDiagramService(defaultDoc)
      newService.connect(repo, { migrateExistingState: true })

      bindService(newService)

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
      return true
    } catch (err) {
      console.error('Failed to purge and reset:', err)
      setError(err instanceof Error ? err.message : 'Failed to reset')
      setIsSaving(false)
      return false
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
    updateEdge,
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
