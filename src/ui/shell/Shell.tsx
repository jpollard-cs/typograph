import {
  NodeChange,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type OnNodeDrag,
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import '@xyflow/react/dist/style.css'

// New Domain Imports
import { AdvancedSettingsModal, type AdvancedSettingsTab } from '../AdvancedSettingsModal'
import {
  GroupModeBanner,
  LinkModeBanner,
  PostGroupBanner,
  RemoteUrlBanner,
  ShareFocusBanner,
} from './banners'
import { GraphCanvas } from './GraphCanvas'
import { STRESS_TEST_ENABLED } from '../../core/config'
import { TGraphDoc, type TTheme } from '../../core/graphSchema'
import { cryptoRandomId } from '../../core/history'
import { pluginRegistry } from '../../core/plugins/registry'
import { areFlowNodesSyncedWithDocument, extractFenceSource } from '../../core/share'
import {
  applyThemeToDOM,
  getEffectiveTheme,
  resolveMermaidAppearanceConfig,
} from '../../core/themeUtils'
import {
  collectPackOwnedTypeIds,
  exportOverlayJson,
  readTypeSystemExtension,
  removeEmbeddedPack,
  setTypeAppearanceOverride,
  setTypeDisabled,
  type TNodeTypeOverride,
} from '../../core/typeSystem'
import { useUserPreferences, useUpdatePreferences } from '../../hooks/useUserPreferences'
import { documentRegistry } from '../../modules/diagram/application/services/DocumentRegistryService'
import { Node as DomainNode } from '../../modules/diagram/domain/models/Node'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { preferencesService } from '../../services/preferences'
import { AppNode, AppEdge } from '../../types/reactflow'
import { FPSMonitor } from '../components/FPSMonitor'
import {
  clearRuntimeErrorLog,
  getRuntimeErrorLog,
  type RuntimeErrorEntry,
  RUNTIME_ERROR_LOG_UPDATED_EVENT,
} from '../diagnostics/runtimeErrorLog'
import { DiagramChooserModal } from '../DiagramChooserModal'
import { DocumentManagerModal } from '../DocumentManagerModal'
import { EventLogViewer } from '../EventLogViewer'
import { resolveShareFocusOutcome } from '../handlers/shareFocus'
import { useDragGrouping } from '../handlers/useDragGrouping'
import { useExportHandlers } from '../handlers/useExportHandlers'
import { useGroupModeHandlers } from '../handlers/useGroupModeHandlers'
import { useImportHandlers } from '../handlers/useImportHandlers'
import { useLayoutHandlers } from '../handlers/useLayoutHandlers'
import { useLinkModeHandlers } from '../handlers/useLinkModeHandlers'
import { useNodeHandlers } from '../handlers/useNodeHandlers'
import { useRemoteDocumentHandlers } from '../handlers/useRemoteDocumentHandlers'
import { useThemeHandlers } from '../handlers/useThemeHandlers'
import { useGraphDocument } from '../hooks/useGraphDocument'
import { useGraphSync } from '../hooks/useGraphSync'
import { useGroupAutoResize } from '../hooks/useGroupAutoResize'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'
import { usePageZoomGuard } from '../hooks/usePageZoomGuard'
import { useStressTest } from '../hooks/useStressTest'
import { MobileControlBar } from '../MobileControlBar'
import { NodeDetailsModal } from '../NodeDetailsModal'
import { applyTypePackFilesToGraphDoc, reportTypePackDiagnostics } from '../open/openTypographFiles'
import { QuickActionsFab } from '../QuickActionsFab'
import { DesktopPanelMode, RightPanel } from '../RightPanel'
import { requestDescriptionFind } from '../RightPanel/components/descriptionEditor/findReplaceRequest'
import {
  buildShareVisualizationFullscreenRequest,
  ShareVisualizationFullscreen,
  type ShareVisualizationFullscreenRequest,
} from '../share/ShareVisualizationFullscreen'
import { VisualizationShareProvider } from '../share/VisualizationShareContext'
import { ShareUrlModal } from '../ShareUrlModal'
import { TopMenu } from '../TopMenu'
import { TronAudioControls } from '../TronAudioControls'
import { TronBackground } from '../TronBackground'
import { shouldAutoFitGraph } from '../utils/graphPerformance'
import { isDAG } from '../utils/lineageUtils'
import { findConnectedNodePosition, findOpenPositionNearPoint } from '../utils/nodePlacement'

type MobilePanelMode = 'hidden' | 'half' | 'full'
type AppNodeDragEvent = Parameters<OnNodeDrag<AppNode>>[0]

function isTronTheme(theme: TTheme | undefined): theme is 'tron' | 'tron-music' {
  return theme === 'tron' || theme === 'tron-music'
}

type InitialPanelState = {
  desktopMode: DesktopPanelMode
  mobileMode: MobilePanelMode
  previewFocusMode: boolean
  fromStorage: boolean
}

function getInitialPanelStateFromStorage(): InitialPanelState {
  const fallback: InitialPanelState = {
    desktopMode: 'quarter',
    mobileMode: 'hidden',
    previewFocusMode: false,
    fromStorage: false,
  }

  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return fallback

  try {
    const raw = localStorage.getItem('diagram-manager.preferences')
    if (!raw) return fallback

    const parsed = JSON.parse(raw) as Partial<{
      documentPanelDesktopMode: unknown
      documentPanelMobileMode: unknown
      documentPreviewFocusMode: unknown
    }>

    const desktopMode =
      parsed.documentPanelDesktopMode === 'hidden' ||
      parsed.documentPanelDesktopMode === 'quarter' ||
      parsed.documentPanelDesktopMode === 'half' ||
      parsed.documentPanelDesktopMode === 'full' ||
      parsed.documentPanelDesktopMode === 'preview'
        ? parsed.documentPanelDesktopMode
        : fallback.desktopMode

    const mobileMode =
      parsed.documentPanelMobileMode === 'hidden' ||
      parsed.documentPanelMobileMode === 'half' ||
      parsed.documentPanelMobileMode === 'full'
        ? parsed.documentPanelMobileMode
        : fallback.mobileMode

    const previewFocusMode =
      typeof parsed.documentPreviewFocusMode === 'boolean'
        ? parsed.documentPreviewFocusMode
        : fallback.previewFocusMode

    return {
      desktopMode,
      mobileMode,
      previewFocusMode,
      fromStorage: true,
    }
  } catch {
    return fallback
  }
}

type ShellProps = {
  statusIndicator?: React.ReactNode
  tronAudioSrc?: string
  tronThemesUnlocked?: boolean
  readOnly?: boolean
}

export function Shell({
  statusIndicator,
  tronAudioSrc,
  tronThemesUnlocked = false,
  readOnly = false,
}: ShellProps) {
  const { fitView, setViewport, screenToFlowPosition, getIntersectingNodes } = useReactFlow()

  // New Domain Hook
  const {
    doc,
    version,
    // nodes: domainNodes, // Unused
    addNode,
    addEdge,
    removeEdge,
    relabelEdge,
    restyleEdge,
    updateEdge,
    moveNode,
    reparentNode,
    setNodeData,
    removeNode,
    removeNodes,
    // save: domainSave, // Unused
    undo,
    redo,
    jumpTo,
    updateNode,
    createGroupWithChildren,
    updateTitle,
    updateConfiguration,
    updateTheme,
    applyLayout,
    replaceDocument,
    purgeAndReset,
    // error, // Unused
    // isSaving, // Unused
    isLoading,
  } = useGraphDocument()

  const autoFitEpochRef = useRef(0)

  // Stress Test Hook
  const { generateStressTestGraph } = useStressTest(replaceDocument)
  const handleStressTest = useCallback(async () => {
    autoFitEpochRef.current += 1
    await generateStressTestGraph(1000)
    autoFitEpochRef.current += 1
    await setViewport({ x: 0, y: 0, zoom: 0.5 }, { duration: 0 })
  }, [generateStressTestGraph, setViewport])

  // User preferences from consolidated storage
  const userPrefs = useUserPreferences()
  const updatePrefs = useUpdatePreferences()

  // Derive showMinimap from preferences
  const showMinimap = userPrefs.showMinimap

  // Check for reduced motion preference (memoized)
  const systemPrefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  )
  const prefersReducedMotion = systemPrefersReducedMotion || userPrefs.reduceMotion

  const [showDocManager, setShowDocManager] = useState(false)
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false)
  const [advancedSettingsInitialTab, setAdvancedSettingsInitialTab] =
    useState<AdvancedSettingsTab>('accessibility')
  const [diagramChooser, setDiagramChooser] = useState<{
    paths: string[]
    resolve: (path: string | null) => void
  } | null>(null)
  const [showDocPicker, setShowDocPicker] = useState(false)
  const [showLinkedDocPicker, setShowLinkedDocPicker] = useState(false)
  const [graphRefLinkSourceId, setGraphRefLinkSourceId] = useState<string | null>(null)
  const [showEventLog, setShowEventLog] = useState(false)
  const [runtimeErrors, setRuntimeErrors] = useState<RuntimeErrorEntry[]>(() =>
    getRuntimeErrorLog()
  )
  const [activeNodeDetails, setActiveNodeDetails] = useState<DomainNode | null>(null)
  const initialPanelStateRef = useRef<InitialPanelState | null>(null)
  if (initialPanelStateRef.current === null) {
    initialPanelStateRef.current = getInitialPanelStateFromStorage()
  }
  const initialPanelState = initialPanelStateRef.current
  const [desktopPanelMode, setDesktopPanelMode] = useState<DesktopPanelMode>(
    initialPanelState.desktopMode
  )
  const [mobilePanelMode, setMobilePanelMode] = useState<MobilePanelMode>(
    initialPanelState.mobileMode
  )
  const [previewFocusMode, setPreviewFocusMode] = useState(initialPanelState.previewFocusMode)
  const [panelUiReady, setPanelUiReady] = useState(false)
  const deferInitialPrefsHydrationRef = useRef(initialPanelState.fromStorage)
  // Note: isTopMenuOpen is currently always false but used by QuickActionsFab's hidden prop
  // TODO: Wire this to actual TopMenu open state if needed in future
  const isTopMenuOpen = false

  // Audio frequency data from TronAudioControls
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null)

  // Lineage mode state - for viewing node ancestry/descendants
  const [lineageMode, setLineageMode] = useState<{
    nodeId: string
    direction: 'upstream' | 'downstream'
  } | null>(null)

  const handleExitLineageMode = useCallback(() => {
    setLineageMode(null)
  }, [])

  // Check if graph is DAG - used to auto-exit lineage mode on cycle
  const graphIsDAG = useMemo(() => {
    if (!doc || !lineageMode) return true
    const edges = doc.edges.map((e) => ({
      id: e.id.toString(),
      source: e.source,
      target: e.target,
      arrowDirection: e.style?.arrowDirection,
    }))
    return isDAG(edges)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version triggers recompute on edge changes
  }, [doc, lineageMode, version])

  // Auto-exit lineage mode if graph becomes cyclic
  useEffect(() => {
    if (lineageMode && !graphIsDAG) {
      setLineageMode(null)
    }
  }, [graphIsDAG, lineageMode])

  const [isMobileViewport, setIsMobileViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  )

  const [rfNodes, setRFNodes, onNodesChangeRF] = useNodesState<AppNode>([])
  const [rfEdges, setRFEdges, onEdgesChangeRF] = useEdgesState<AppEdge>([])
  const rfNodeCountRef = useRef(0)
  rfNodeCountRef.current = rfNodes.length

  const fitAfterRemoteLoad = useCallback(() => {
    setTimeout(() => {
      if (shouldAutoFitGraph(rfNodeCountRef.current)) {
        void fitView({ padding: 0.2, duration: 300 })
      }
    }, 100)
  }, [fitView])

  const {
    remoteSourceUrl,
    remoteSessionActive,
    dismissRemoteBanner,
    showRemoteBanner,
    shareBootSettled,
    pendingShareFocus,
    clearPendingShareFocus,
    shareModalMode,
    pendingVisualizationShare,
    closeShareModal,
    handleOpenFromUrl,
    handleCopyShareLink,
    handleCopyVisualizationShareLink,
    submitOpenFromUrl,
    submitCopyShareLink,
  } = useRemoteDocumentHandlers({
    replaceDocument,
    ready: !isLoading,
    onLoadSuccess: fitAfterRemoteLoad,
    shareLinkDefaults: {
      theme: userPrefs.theme === 'light' || userPrefs.theme === 'dark' ? userPrefs.theme : null,
      cvd:
        userPrefs.colorVisionMode === 'default' ||
        userPrefs.colorVisionMode === 'red-green' ||
        userPrefs.colorVisionMode === 'blue-yellow'
          ? userPrefs.colorVisionMode
          : null,
    },
  })

  // Read-only for remote sessions and while a ?url= boot fetch is still in flight
  // (placeholder doc would otherwise accept edits that are about to be replaced).
  const sessionReadOnly = readOnly || remoteSessionActive || !shareBootSettled
  const [embedMode, setEmbedMode] = useState(false)
  const [shareFocusWarning, setShareFocusWarning] = useState<string | null>(null)
  const [shareFocusStartLine, setShareFocusStartLine] = useState<number | null>(null)
  const [shareVizFullscreen, setShareVizFullscreen] =
    useState<ShareVisualizationFullscreenRequest | null>(null)
  const shareFocusAppliedRef = useRef(false)

  // Keep browser/page zoom from hijacking the app layout when enabled.
  usePageZoomGuard(!sessionReadOnly && userPrefs.preventBrowserZoom)

  useEffect(() => {
    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768)
    }

    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Hydrate panel UI state from user preferences as they load/update.
  // If we bootstrapped from localStorage synchronously, ignore the initial
  // default snapshot from useSyncExternalStore until it catches up.
  useEffect(() => {
    if (deferInitialPrefsHydrationRef.current) {
      const prefsMatchInitialState =
        userPrefs.documentPanelDesktopMode === initialPanelState.desktopMode &&
        userPrefs.documentPanelMobileMode === initialPanelState.mobileMode &&
        userPrefs.documentPreviewFocusMode === initialPanelState.previewFocusMode

      if (!prefsMatchInitialState) {
        return
      }

      deferInitialPrefsHydrationRef.current = false
      return
    }

    setDesktopPanelMode((prev) =>
      prev === userPrefs.documentPanelDesktopMode ? prev : userPrefs.documentPanelDesktopMode
    )
    setMobilePanelMode((prev) =>
      prev === userPrefs.documentPanelMobileMode ? prev : userPrefs.documentPanelMobileMode
    )
    setPreviewFocusMode((prev) =>
      prev === userPrefs.documentPreviewFocusMode ? prev : userPrefs.documentPreviewFocusMode
    )
  }, [
    initialPanelState.desktopMode,
    initialPanelState.mobileMode,
    initialPanelState.previewFocusMode,
    userPrefs.documentPanelDesktopMode,
    userPrefs.documentPanelMobileMode,
    userPrefs.documentPreviewFocusMode,
  ])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const raf = window.requestAnimationFrame(() => setPanelUiReady(true))
    return () => window.cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncRuntimeErrors = () => {
      setRuntimeErrors(getRuntimeErrorLog())
    }

    window.addEventListener(RUNTIME_ERROR_LOG_UPDATED_EVENT, syncRuntimeErrors)
    return () => window.removeEventListener(RUNTIME_ERROR_LOG_UPDATED_EVENT, syncRuntimeErrors)
  }, [])

  const handleDesktopPanelModeChange = useCallback(
    (mode: DesktopPanelMode) => {
      setDesktopPanelMode(mode)
      updatePrefs({ documentPanelDesktopMode: mode })
    },
    [updatePrefs]
  )

  const handleMobilePanelModeChange = useCallback(
    (mode: MobilePanelMode) => {
      setMobilePanelMode(mode)
      updatePrefs({ documentPanelMobileMode: mode })
    },
    [updatePrefs]
  )

  const handlePreviewFocusModeChange = useCallback(
    (enabled: boolean) => {
      setPreviewFocusMode(enabled)
      updatePrefs({ documentPreviewFocusMode: enabled })
    },
    [updatePrefs]
  )

  const currentDocId = useMemo(() => {
    if (typeof window === 'undefined') return 'typograph-main'
    // Persist against the stable repository/document key in the URL,
    // not GraphDocument.id (which may be regenerated across sessions).
    return new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
  }, [])

  /**
   * INITIAL FIT VIEW AFTER LOADING
   *
   * When the graph loads (isLoading becomes false), we need to trigger fitView
   * to ensure the viewport shows all nodes.
   */
  const initialFitDoneRef = useRef(false)
  useEffect(() => {
    if (!isLoading && shouldAutoFitGraph(rfNodes.length) && !initialFitDoneRef.current) {
      const autoFitEpoch = autoFitEpochRef.current
      const timer = setTimeout(() => {
        if (autoFitEpoch !== autoFitEpochRef.current) return
        if (!shouldAutoFitGraph(rfNodeCountRef.current)) return
        initialFitDoneRef.current = true
        void fitView({
          padding: 0.2,
          duration: 0,
          ...(userPrefs.preventBrowserZoom ? {} : { maxZoom: 1 }),
        })
      }, 50)

      return () => clearTimeout(timer)
    }
  }, [isLoading, rfNodes.length, fitView, userPrefs.preventBrowserZoom])

  // When browser zoom is allowed, keep initial graph zoom at or below 100%
  // so refreshes cannot reopen into an over-zoomed canvas state.
  useEffect(() => {
    if (isLoading || !shouldAutoFitGraph(rfNodes.length) || userPrefs.preventBrowserZoom) {
      return
    }

    const autoFitEpoch = autoFitEpochRef.current
    const timer = setTimeout(() => {
      if (autoFitEpoch !== autoFitEpochRef.current) return
      if (shouldAutoFitGraph(rfNodeCountRef.current)) {
        void fitView({ padding: 0.2, duration: 200, maxZoom: 1 })
      }
    }, 50)

    return () => clearTimeout(timer)
  }, [isLoading, rfNodes.length, fitView, userPrefs.preventBrowserZoom])

  // Handler Hooks
  const {
    handleAddNode,
    handleDeleteSelection,
    selectionCount,
    addNeighborWrapper,
    deleteNodeWrapper,
  } = useNodeHandlers({
    doc,
    addNode,
    removeNode,
    removeNodes,
    reparentNode,
    addEdge,
    rfNodes,
  })

  const selectedNodeId = useMemo(() => {
    let selectedId: string | null = null
    for (const node of rfNodes) {
      if (!node.selected) continue
      if (selectedId !== null) return null
      selectedId = node.id
    }
    return selectedId
  }, [rfNodes])

  const selectedEdgeId = useMemo(() => {
    let selectedId: string | null = null
    for (const edge of rfEdges) {
      if (!edge.selected) continue
      if (selectedId !== null) return null
      selectedId = edge.id
    }
    return selectedId
  }, [rfEdges])

  const restoredSelectionDocRef = useRef<string | null>(null)

  useEffect(() => {
    if (restoredSelectionDocRef.current === currentDocId) return
    restoredSelectionDocRef.current = null
  }, [currentDocId])

  useEffect(() => {
    if (isLoading) return
    if (!doc) return
    if (restoredSelectionDocRef.current === currentDocId) return

    // Share deep-links own selection; skip preference restore for this open.
    if (pendingShareFocus?.nodeId && !shareFocusAppliedRef.current) {
      restoredSelectionDocRef.current = currentDocId
      return
    }

    const savedDocId = userPrefs.documentPanelSelectionDocId
    const savedNodeId = userPrefs.documentPanelSelectedNodeId
    const savedEdgeId = userPrefs.documentPanelSelectedEdgeId
    const docIdsMatch = savedDocId === currentDocId
    const shouldApplyLegacySelectionForMainDoc =
      currentDocId === 'typograph-main' &&
      typeof savedDocId === 'string' &&
      savedDocId.startsWith('graph_')
    const shouldAttemptRestore = docIdsMatch || shouldApplyLegacySelectionForMainDoc

    if (shouldAttemptRestore) {
      // Wait for React Flow nodes/edges to hydrate before attempting restore.
      // Otherwise we can miss the saved selection and incorrectly mark restore complete.
      if (savedNodeId && doc.nodes.length > 0 && rfNodes.length === 0) return
      if (!savedNodeId && savedEdgeId && doc.edges.length > 0 && rfEdges.length === 0) return
    }

    if (shouldAttemptRestore) {
      if (savedNodeId && rfNodes.some((node) => node.id === savedNodeId)) {
        setRFNodes((nodes) => {
          let changed = false
          const next = nodes.map((node) => {
            const shouldSelect = node.id === savedNodeId
            if (node.selected === shouldSelect) return node
            changed = true
            return { ...node, selected: shouldSelect }
          })
          return changed ? next : nodes
        })
        setRFEdges((edges) => {
          let changed = false
          const next = edges.map((edge) => {
            if (!edge.selected) return edge
            changed = true
            return { ...edge, selected: false }
          })
          return changed ? next : edges
        })
      } else if (savedEdgeId && rfEdges.some((edge) => edge.id === savedEdgeId)) {
        setRFEdges((edges) => {
          let changed = false
          const next = edges.map((edge) => {
            const shouldSelect = edge.id === savedEdgeId
            if (edge.selected === shouldSelect) return edge
            changed = true
            return { ...edge, selected: shouldSelect }
          })
          return changed ? next : edges
        })
        setRFNodes((nodes) => {
          let changed = false
          const next = nodes.map((node) => {
            if (!node.selected) return node
            changed = true
            return { ...node, selected: false }
          })
          return changed ? next : nodes
        })
      }
    }

    restoredSelectionDocRef.current = currentDocId
  }, [
    doc,
    currentDocId,
    isLoading,
    pendingShareFocus?.nodeId,
    rfEdges,
    rfNodes,
    setRFEdges,
    setRFNodes,
    userPrefs.documentPanelSelectedEdgeId,
    userPrefs.documentPanelSelectedNodeId,
    userPrefs.documentPanelSelectionDocId,
  ])

  // Apply ?theme / ?cvd / ?embed / ?node / ?block after a share URL open.
  useEffect(() => {
    if (!pendingShareFocus) return

    if (pendingShareFocus.embed) {
      setEmbedMode(true)
    }
    if (pendingShareFocus.theme) {
      updatePrefs({ theme: pendingShareFocus.theme })
    }
    if (pendingShareFocus.cvd) {
      updatePrefs({ colorVisionMode: pendingShareFocus.cvd })
    }

    // Appearance-only share params (no document focus) can clear immediately.
    if (!pendingShareFocus.nodeId && !pendingShareFocus.block) {
      clearPendingShareFocus()
      return
    }

    // Wait for remote boot to finish so we never focus against a stale local doc,
    // and wait for React Flow to sync the *current* document node ids.
    if (isLoading || !doc || !shareBootSettled) return
    if (shareFocusAppliedRef.current) return
    if (pendingShareFocus.nodeId && !remoteSessionActive) {
      // Boot settled without a remote session (fetch failed) — focus was cleared
      // in the loader; nothing left to apply.
      shareFocusAppliedRef.current = true
      clearPendingShareFocus()
      return
    }

    const documentNodeIds = doc.nodes.map((node) => node.id.toString())
    const flowNodeIds = rfNodes.map((node) => node.id)
    if (
      !areFlowNodesSyncedWithDocument({
        documentNodeIds,
        flowNodeIds,
        requiredNodeId: pendingShareFocus.nodeId,
      })
    ) {
      return
    }

    const targetNode = pendingShareFocus.nodeId
      ? doc.nodes.find((node) => node.id.toString() === pendingShareFocus.nodeId)
      : undefined
    const outcome = resolveShareFocusOutcome({
      request: pendingShareFocus,
      nodeExists: Boolean(targetNode),
      markdown: targetNode?.data.description,
    })

    if (outcome.warning) {
      setShareFocusWarning(outcome.warning)
    }

    if (outcome.nodeId && outcome.nodeFound) {
      setRFNodes((nodes) => {
        let changed = false
        const next = nodes.map((node) => {
          const shouldSelect = node.id === outcome.nodeId
          if (node.selected === shouldSelect) return node
          changed = true
          return { ...node, selected: shouldSelect }
        })
        return changed ? next : nodes
      })
      setRFEdges((edges) => {
        let changed = false
        const next = edges.map((edge) => {
          if (!edge.selected) return edge
          changed = true
          return { ...edge, selected: false }
        })
        return changed ? next : edges
      })

      // Open the document panel so the focused description is visible.
      // When a block is present we open the viz fullscreen modal instead of
      // (or in addition to) the editor chrome — skip panel for block focus,
      // especially embed mode which should stay modal-only.
      if (!outcome.block) {
        if (isMobileViewport) {
          if (mobilePanelMode === 'hidden') {
            handleMobilePanelModeChange('half')
          }
        } else if (desktopPanelMode === 'hidden') {
          handleDesktopPanelModeChange('half')
        }
      }
    }

    if (outcome.block && targetNode?.data.description) {
      const source = extractFenceSource(targetNode.data.description, outcome.block)
      setShareVizFullscreen(
        buildShareVisualizationFullscreenRequest({
          language: outcome.block.language,
          index: outcome.block.index,
          source,
        })
      )
      setShareFocusStartLine(outcome.block.startLine)
    }

    shareFocusAppliedRef.current = true
    restoredSelectionDocRef.current = currentDocId
    clearPendingShareFocus()
  }, [
    clearPendingShareFocus,
    currentDocId,
    desktopPanelMode,
    doc,
    handleDesktopPanelModeChange,
    handleMobilePanelModeChange,
    isLoading,
    isMobileViewport,
    mobilePanelMode,
    pendingShareFocus,
    remoteSessionActive,
    rfNodes,
    setRFEdges,
    setRFNodes,
    shareBootSettled,
    updatePrefs,
  ])

  // Scroll/highlight the shared fence once after focus resolves (do not re-run on
  // later selection/panel changes — that yank-scrolled users away from their work).
  useEffect(() => {
    if (shareFocusStartLine === null) return
    if (typeof document === 'undefined') return

    const startLine = shareFocusStartLine
    let attempts = 0
    const maxAttempts = 40
    const timer = window.setInterval(() => {
      attempts += 1
      const target = document.querySelector<HTMLElement>(`[data-source-start="${startLine}"]`)
      if (target) {
        target.classList.add('share-focus-target')
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        window.clearInterval(timer)
        setShareFocusStartLine(null)
        return
      }
      if (attempts >= maxAttempts) {
        window.clearInterval(timer)
        setShareFocusStartLine(null)
      }
    }, 100)

    return () => window.clearInterval(timer)
  }, [shareFocusStartLine])

  useEffect(() => {
    if (isLoading) return
    if (!doc) return
    if (restoredSelectionDocRef.current !== currentDocId) return

    if (
      userPrefs.documentPanelSelectionDocId === currentDocId &&
      userPrefs.documentPanelSelectedNodeId === selectedNodeId &&
      userPrefs.documentPanelSelectedEdgeId === selectedEdgeId
    ) {
      return
    }

    updatePrefs({
      documentPanelSelectionDocId: currentDocId,
      documentPanelSelectedNodeId: selectedNodeId,
      documentPanelSelectedEdgeId: selectedEdgeId,
    })
  }, [
    doc,
    currentDocId,
    isLoading,
    selectedEdgeId,
    selectedNodeId,
    updatePrefs,
    userPrefs.documentPanelSelectedEdgeId,
    userPrefs.documentPanelSelectedNodeId,
    userPrefs.documentPanelSelectionDocId,
  ])

  const hasSavedSelectionForCurrentDoc = useMemo(
    () =>
      userPrefs.documentPanelSelectionDocId === currentDocId &&
      Boolean(userPrefs.documentPanelSelectedNodeId || userPrefs.documentPanelSelectedEdgeId),
    [
      currentDocId,
      userPrefs.documentPanelSelectedEdgeId,
      userPrefs.documentPanelSelectedNodeId,
      userPrefs.documentPanelSelectionDocId,
    ]
  )

  const isSelectionRestorePending =
    !isLoading &&
    Boolean(doc) &&
    hasSavedSelectionForCurrentDoc &&
    restoredSelectionDocRef.current !== currentDocId

  const disablePanelTransition = !panelUiReady || isSelectionRestorePending

  const handleOpenLinkedGraphPickerFromNode = useCallback((sourceId: string) => {
    setGraphRefLinkSourceId(sourceId)
    setShowLinkedDocPicker(true)
  }, [])

  // Filter State
  const [filterText, setFilterText] = useState('')

  // Compute visible nodes based on filters
  const visibleNodesData = useMemo(() => {
    if (!doc) return { nodeIds: new Set<string>() }

    const nodeIds = new Set<string>()
    const filterTerm = filterText.toLowerCase()
    for (const node of doc.nodes) {
      // Search check
      if (filterTerm) {
        const matchLabel = node.label.toLowerCase().includes(filterTerm)
        const matchDesc = node.data.description?.toLowerCase().includes(filterTerm)
        if (!matchLabel && !matchDesc) continue
      }

      nodeIds.add(String(node.id))
    }

    return { nodeIds }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- doc mutates in place; version is required as the change signal
  }, [doc, filterText, version])
  const visibleGraphElements = useMemo(() => {
    if (!filterText) return { nodes: rfNodes, edges: rfEdges }

    const visibleNodeIds = visibleNodesData.nodeIds
    return {
      nodes: rfNodes.filter((node) => visibleNodeIds.has(node.id)),
      edges: rfEdges.filter(
        (edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
      ),
    }
  }, [filterText, rfEdges, rfNodes, visibleNodesData.nodeIds])
  const visibleNodeCountRef = useRef(0)
  visibleNodeCountRef.current = visibleNodesData.nodeIds.size
  const { handleLayout } = useLayoutHandlers({
    doc,
    applyLayout,
    setNodeData,
    visibleNodeIds: visibleNodesData.nodeIds,
  })

  const { handleExportJSON, handlePluginExport } = useExportHandlers({
    doc,
    rfNodes,
    rfEdges,
  })

  // Fit view when filter changes or new doc loaded (if significant change)
  // Fit view when filter changes or new doc loaded (if significant change)
  const prevVisibleCount = useRef(0)
  useEffect(() => {
    const currentCount = visibleNodesData.nodeIds.size

    // Only trigger if count changed significantly or first load
    // And ensure we have nodes to fit
    if (shouldAutoFitGraph(currentCount) && currentCount !== prevVisibleCount.current) {
      prevVisibleCount.current = currentCount
      const autoFitEpoch = autoFitEpochRef.current

      // Small timeout to allow nodes to render
      const timer = setTimeout(() => {
        if (autoFitEpoch !== autoFitEpochRef.current) return
        if (shouldAutoFitGraph(visibleNodeCountRef.current)) {
          void fitView({ padding: 0.2, duration: 500 })
        }
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [visibleNodesData.nodeIds.size, fitView])

  const {
    handleImportJSON,
    handlePluginImport,
    handleOpenTypographDocument,
    handleOpenTypographFolder,
    supportsFolderOpen,
  } = useImportHandlers({
    replaceDocument,
    onImportSuccess: () => {
      setTimeout(() => {
        if (shouldAutoFitGraph(rfNodeCountRef.current)) {
          void fitView({ padding: 0.2, duration: 300 })
        }
      }, 100)
    },
    onChooseDiagram: (paths) =>
      new Promise((resolve) => {
        setDiagramChooser({
          paths,
          resolve: (path) => {
            setDiagramChooser(null)
            resolve(path)
          },
        })
      }),
  })

  const handleExportPreferences = useCallback(() => {
    const serialized = preferencesService.exportToJson()
    const blob = new Blob([serialized], { type: 'application/json' })
    const href = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = href
    anchor.download = `typograph-preferences-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(href)
  }, [])

  const handleImportPreferences = useCallback(async (file: File) => {
    try {
      const serialized = await file.text()
      await preferencesService.importFromJson(serialized)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to import preferences from this file.'
      window.alert(message)
    }
  }, [])

  const { handleThemeChange, handleBackgroundChange } = useThemeHandlers({
    doc,
    updateTheme,
    updateConfiguration,
  })

  const {
    linkMode,
    linkModeFirstNode,
    handleStartLinkMode,
    handleLinkModeTap,
    handleToggleLinkMode,
    setLinkMode,
    setLinkModeFirstNode,
  } = useLinkModeHandlers({ addEdge })

  const [showPostGroupBanner, setShowPostGroupBanner] = useState(false)
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cleanup banner timer on unmount
  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current)
      }
    }
  }, [])

  // Group mode handlers - for creating subgraphs via node selection
  const {
    groupMode,
    groupModeNodes,
    handleToggleGroupMode,
    handleGroupModeTap,
    handleConfirmGroup,
    handleCancelGroupMode,
  } = useGroupModeHandlers({
    addNode,
    reparentNode,
    setNodeData,
    createGroupWithChildren,
    getRFNodes: () => rfNodes,
    onGroupCreated: () => {
      // Check if auto-layout is enabled
      const autoLayout = doc?.configuration?.layout?.autoLayoutOnGroup

      if (autoLayout) {
        // Apply layout immediately
        void handleLayout()
      } else {
        // Show banner
        setShowPostGroupBanner(true)
        // Auto-hide after 8 seconds - store timer ID for cleanup
        bannerTimerRef.current = setTimeout(() => setShowPostGroupBanner(false), 8000)
      }
    },
  })

  // Wrapper handlers for mutual exclusivity - only one mode can be active at a time
  const handleToggleLinkModeExclusive = useCallback(() => {
    if (!linkMode) {
      // Entering link mode - exit group mode if active
      handleCancelGroupMode()
    }
    handleToggleLinkMode()
  }, [linkMode, handleToggleLinkMode, handleCancelGroupMode])

  const handleToggleGroupModeExclusive = useCallback(() => {
    if (!groupMode) {
      // Entering group mode - exit link mode if active
      setLinkMode(false)
      setLinkModeFirstNode(null)
    }
    handleToggleGroupMode()
  }, [groupMode, handleToggleGroupMode, setLinkMode, setLinkModeFirstNode])

  // Direct connect handler - connects 2 selected nodes without entering link mode
  const handleConnectSelected = useCallback(() => {
    const selectedNodes = rfNodes.filter((n) => n.selected)
    if (selectedNodes.length === 2) {
      // Use leftmost node as source for consistent directionality
      const sorted = [...selectedNodes].sort((a, b) => a.position.x - b.position.x)
      addEdge(sorted[0].id, sorted[1].id)
    }
  }, [rfNodes, addEdge])

  // Auto-Resize Hook - handles resize during drag events
  const { onNodeDrag: onAutoResizeDrag, onNodeDragStop: onAutoResizeDragStop } = useGroupAutoResize(
    {
      moveNode,
      setNodeData,
      getRFNodes: () => rfNodes,
      nodes: rfNodes,
    }
  )

  // Drag-to-Group Hooks
  const {
    dragTargetGroupId,
    dragLeavingGroupId,
    onNodeDragStart,
    onNodeDrag: onDragGroupingDrag,
    onNodeDragStop: onDragGroupingStop,
  } = useDragGrouping({
    moveNode,
    reparentNode,
    setNodeData,
    getRFNodes: () => rfNodes,
  })

  // Combined onNodeDrag handler
  const combinedOnNodeDrag = useCallback(
    (event: AppNodeDragEvent, node: AppNode, nodes: AppNode[]) => {
      const allowResize = onDragGroupingDrag(event, node, nodes)
      // Always auto-resize. The hook handles parentId checks.
      // If allowResize is explicitly false, it means we are escaping, so we pass that flag.
      const isEscaping = allowResize === false
      onAutoResizeDrag(event, node, nodes, isEscaping)
    },
    [onDragGroupingDrag, onAutoResizeDrag]
  )

  const combinedOnNodeDragStop = useCallback(
    (event: AppNodeDragEvent, node: AppNode, nodes: AppNode[]) => {
      const wasReparented = onDragGroupingStop(event, node, nodes)

      // If not reparented/detached, we must save the new position manually
      // strictly for the node that was dragged.
      if (!wasReparented) {
        moveNode(node.id, node.position.x, node.position.y)
      }

      if (!wasReparented && onAutoResizeDragStop) {
        onAutoResizeDragStop(event, node, nodes)
      }
    },
    [onDragGroupingStop, onAutoResizeDragStop, moveNode]
  )

  // Keyboard shortcuts for undo/redo
  useKeyboardShortcuts({
    onUndo: () => void undo(),
    onRedo: () => void redo(),
    onCancelGroup: handleCancelGroupMode,
    groupMode,
    enabled: !sessionReadOnly,
  })

  // Preferences are now handled by useUserPreferences hook

  // Handle adding/editing node types
  const applyTypeSystemDoc = useCallback(
    (next: TGraphDoc) => {
      if (!doc) return
      updateConfiguration({ nodeTypes: next.configuration?.nodeTypes })
      if (next.typeDependencies) {
        doc.updateTypeDependencies(next.typeDependencies)
      } else {
        doc.updateTypeDependencies([])
      }
      if (next.extensions) {
        doc.updateExtensions(next.extensions)
      }
    },
    [doc, updateConfiguration]
  )

  const handleAddNodeType = useCallback(
    (t: {
      type: string
      label: string
      style: { bgColor: string; textColor: string }
      icon?: string
      remoteIcon?: string
    }) => {
      if (!doc) return
      const dto = GraphDocumentMapper.toDTO(doc)
      const extension = readTypeSystemExtension(dto.extensions)
      const packOwned = extension ? collectPackOwnedTypeIds(extension.packs) : new Set<string>()

      if (packOwned.has(t.type)) {
        const current = (doc.configuration?.nodeTypes || []).find((ct) => ct.type === t.type)
        // Only compare fields pack overrides can persist (TNodeTypeOverride has no remoteIcon).
        const unchanged =
          current &&
          current.label === t.label &&
          (current.icon ?? undefined) === (t.icon ?? undefined) &&
          current.style?.bgColor === t.style.bgColor &&
          current.style?.textColor === t.style.textColor
        if (unchanged) return

        const override: TNodeTypeOverride = {
          label: t.label,
          icon: t.icon,
          style: t.style,
        }
        applyTypeSystemDoc(setTypeAppearanceOverride(dto, t.type, override))
        return
      }

      const currentTypes = doc.configuration?.nodeTypes || []
      const exists = currentTypes.find((ct) => ct.type === t.type)

      const newTypes = exists
        ? currentTypes.map((ct) => (ct.type === t.type ? t : ct))
        : [...currentTypes, t]

      updateConfiguration({ nodeTypes: newTypes })
    },
    [applyTypeSystemDoc, doc, updateConfiguration]
  )

  const handleSetQuickActionTypes = useCallback(
    (typeIds: string[]) => {
      updateConfiguration({ quickActionTypes: typeIds })
    },
    [updateConfiguration]
  )

  // Handle deleting node types
  const handleDeleteNodeType = useCallback(
    (typeId: string) => {
      if (!doc) return
      const dto = GraphDocumentMapper.toDTO(doc)
      const extension = readTypeSystemExtension(dto.extensions)
      const packOwned = extension ? collectPackOwnedTypeIds(extension.packs) : new Set<string>()

      if (packOwned.has(typeId)) {
        applyTypeSystemDoc(setTypeDisabled(dto, typeId, true))
        return
      }

      const currentTypes = doc?.configuration?.nodeTypes || []
      const currentQuickActionTypes = doc?.configuration?.quickActionTypes
      const nextConfig: {
        nodeTypes: typeof currentTypes
        quickActionTypes?: string[]
      } = {
        nodeTypes: currentTypes.filter((t) => t.type !== typeId),
      }

      if (currentQuickActionTypes) {
        nextConfig.quickActionTypes = currentQuickActionTypes.filter((id) => id !== typeId)
      }

      updateConfiguration(nextConfig)
    },
    [applyTypeSystemDoc, doc, updateConfiguration]
  )

  const handleImportTypePack = useCallback(
    async (file: File) => {
      if (!doc) return
      try {
        const dto = GraphDocumentMapper.toDTO(doc)
        const result = await applyTypePackFilesToGraphDoc(dto, [file])
        reportTypePackDiagnostics(result.diagnosticsMessage)
        applyTypeSystemDoc(result.doc)
      } catch (error) {
        console.error('Type pack import failed:', error)
        window.alert(error instanceof Error ? error.message : String(error))
      }
    },
    [applyTypeSystemDoc, doc]
  )

  const handleRemoveTypePack = useCallback(
    (packId: string) => {
      if (!doc) return
      if (!confirm(`Remove type pack "${packId}" from this document?`)) return
      const dto = GraphDocumentMapper.toDTO(doc)
      applyTypeSystemDoc(removeEmbeddedPack(dto, packId))
    },
    [applyTypeSystemDoc, doc]
  )

  const handleTogglePackType = useCallback(
    (typeId: string, disabled: boolean) => {
      if (!doc) return
      const dto = GraphDocumentMapper.toDTO(doc)
      applyTypeSystemDoc(setTypeDisabled(dto, typeId, disabled))
    },
    [applyTypeSystemDoc, doc]
  )

  const handleExportPackOverlay = useCallback(
    (packId?: string) => {
      if (!doc) return
      const dto = GraphDocumentMapper.toDTO(doc)
      const payload = exportOverlayJson(dto, packId)
      const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      const suffix = packId ? packId.replace(/[^a-z0-9._-]+/gi, '_') : 'all'
      anchor.href = url
      anchor.download = `type-system-overlay.${suffix}.json`
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 100)
    },
    [doc]
  )

  // Apply theme
  const theme = doc?.theme
  const tronThemeAvailable = tronThemesUnlocked && !isMobileViewport
  const tronVisualsActive = isTronTheme(theme) && tronThemeAvailable
  const displayedTheme: TTheme | undefined =
    isTronTheme(theme) && !tronThemeAvailable ? 'dark' : theme
  const tronMusicActive =
    theme === 'tron-music' && tronThemeAvailable && !prefersReducedMotion && !!tronAudioSrc
  const hasDoc = !!doc
  useEffect(() => {
    if (hasDoc) {
      const effectiveTheme = getEffectiveTheme(displayedTheme, userPrefs.theme)
      applyThemeToDOM(effectiveTheme)
    }
  }, [displayedTheme, hasDoc, userPrefs.theme])

  const onOpenDetails = useCallback(
    (nodeId: string) => {
      const node = doc?.nodes.find((n) => n.id.toString() === nodeId)
      if (node) setActiveNodeDetails(node)
    },
    [doc]
  )

  // Use the sync hook
  useGraphSync({
    doc: doc || undefined,
    colorVisionMode: userPrefs.colorVisionMode,
    renderTheme: displayedTheme || 'light',
    version,
    setRFNodes,
    setRFEdges,
    setNodeData,
    relabelEdge,
    restyleEdge,
    removeEdge,
    onOpenDetails,
    addNeighborWrapper,
    addReferencedNeighbor: handleOpenLinkedGraphPickerFromNode,
    deleteNodeWrapper,
    handleStartLinkMode,
    handleLinkModeTap,
    linkMode,
    linkModeFirstNode,
    groupMode,
    groupModeNodes,
    dragTargetGroupId,
    dragLeavingGroupId,
    lineageMode,
    onExitLineageMode: handleExitLineageMode,
    hideUnlinked: userPrefs.hideUnlinked,
    readOnly: sessionReadOnly,
  })

  // --- Render ---

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      onNodesChangeRF(changes as NodeChange<AppNode>[])

      // Log unique change types to see if we are looping
      // const types = new Set(changes.map(c => c.type))
      // console.log('[Shell] onNodesChange', Array.from(types))

      changes.forEach((change) => {
        if (change.type === 'remove') {
          removeNode(change.id)
        }
      })

      // Delegate auto-resizing to the hook (handles dimensions/position changes)
      // processNodeChanges(changes) // Moved to GroupNode component
    },
    [removeNode, onNodesChangeRF]
  )

  const handleTitleChange = useCallback(
    (t: string) => {
      updateTitle(t)
    },
    [updateTitle]
  )
  const handleEdgeChange = useCallback(
    (id: string, patch: unknown) => {
      updateEdge(id, patch as Partial<import('../../modules/diagram/domain/models/Edge').Edge>)
    },
    [updateEdge]
  )

  const handleConfigChange = (key: string, value: unknown) => {
    updateConfiguration({
      layout: {
        ...(doc?.configuration?.layout || {}),
        [key]: value,
      },
    })
  }

  const handlePurge = useCallback(async () => {
    if (!confirm('This will delete all your diagrams. Are you sure?')) return

    // Reset all active modes
    setLineageMode(null)
    setLinkMode(false)
    setLinkModeFirstNode(null)
    handleCancelGroupMode()
    setShowPostGroupBanner(false)

    // Clear any selections before purge
    setRFNodes((nodes) => nodes.map((n) => ({ ...n, selected: false })))
    setRFEdges((edges) => edges.map((e) => ({ ...e, selected: false })))

    // Use domain layer to purge and reset
    const result = await purgeAndReset()
    if (!result.ok) {
      alert(result.error ? `Failed to clear diagrams: ${result.error}` : 'Failed to clear diagrams')
      return
    }

    // Fit viewport to new content after a brief delay for render
    setTimeout(() => {
      void fitView({ duration: 300 })
    }, 100)
  }, [
    purgeAndReset,
    setLinkMode,
    setLinkModeFirstNode,
    handleCancelGroupMode,
    setRFNodes,
    setRFEdges,
    fitView,
  ])

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: AppNode) => {
      if (linkMode) {
        if (!linkModeFirstNode) {
          setLinkModeFirstNode(node.id)
        } else {
          if (node.id !== linkModeFirstNode) {
            addEdge(linkModeFirstNode, node.id)
          }
          setLinkMode(false)
          setLinkModeFirstNode(null)
        }
      } else if (groupMode) {
        // Group mode: toggle node in selection
        handleGroupModeTap(node.id)
      } else {
        // Normal selection handled by RF
      }
    },
    [
      linkMode,
      linkModeFirstNode,
      groupMode,
      handleGroupModeTap,
      addEdge,
      setLinkMode,
      setLinkModeFirstNode,
    ]
  )
  // ...

  // Handle inserting a graph reference
  const handleInsertGraphRef = useCallback(
    (docId: string) => {
      const currentDocId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
          : 'typograph-main'
      if (docId === currentDocId) return

      const docInfo = documentRegistry.get(docId)
      if (!docInfo) return

      const position = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      })
      const placement = findOpenPositionNearPoint({
        anchor: position,
        isOccupied: (candidateRect) => getIntersectingNodes(candidateRect, true).length > 0,
      })

      addNode({
        type: 'box',
        label: docInfo.title,
        position: placement,
        data: {
          kind: 'service', // Default to service style for linked graphs
          graphId: docId,
          label: docInfo.title,
          description: `Reference to graph: **${docInfo.title}**`,
        },
      })
    },
    [addNode, getIntersectingNodes, screenToFlowPosition]
  )

  const handleOpenLinkedGraphPicker = useCallback(() => {
    if (!selectedNodeId) return
    handleOpenLinkedGraphPickerFromNode(selectedNodeId)
  }, [selectedNodeId, handleOpenLinkedGraphPickerFromNode])

  const handleInsertGraphRefLinked = useCallback(
    (docId: string, sourceId: string) => {
      const currentDocId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
          : 'typograph-main'
      if (docId === currentDocId) return

      const docInfo = documentRegistry.get(docId)
      if (!docInfo) return

      const rfNodesMap = new Map(rfNodes.map((node) => [node.id, node]))
      const getAbsolutePosition = (nodeId: string): { x: number; y: number } => {
        let x = 0
        let y = 0
        let currentId: string | undefined = nodeId
        while (currentId) {
          const node = rfNodesMap.get(currentId)
          if (!node) break
          x += node.position.x
          y += node.position.y
          currentId = node.parentId
        }
        return { x, y }
      }

      let position = screenToFlowPosition({
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
      })

      if (rfNodesMap.has(sourceId)) {
        const sourceNode = rfNodesMap.get(sourceId)
        const sourceAbsolute = getAbsolutePosition(sourceId)
        const sourceData = sourceNode?.data as { width?: number; height?: number } | undefined

        position = findConnectedNodePosition({
          sourceRect: {
            x: sourceAbsolute.x,
            y: sourceAbsolute.y,
            width: sourceNode?.measured?.width ?? sourceNode?.width ?? sourceData?.width ?? 260,
            height: sourceNode?.measured?.height ?? sourceNode?.height ?? sourceData?.height ?? 120,
          },
          direction: 'right',
          isOccupied: (candidateRect) =>
            getIntersectingNodes(candidateRect, true).some((node) => node.id !== sourceId),
        })
      } else {
        position = findOpenPositionNearPoint({
          anchor: position,
          isOccupied: (candidateRect) => getIntersectingNodes(candidateRect, true).length > 0,
        })
      }

      const newId = cryptoRandomId()
      const inserted = addNode({
        id: newId,
        type: 'box',
        label: docInfo.title,
        position,
        data: {
          kind: 'service',
          graphId: docId,
          label: docInfo.title,
          description: `Reference to graph: **${docInfo.title}**`,
        },
      })

      if (inserted) {
        addEdge(sourceId, newId)
      }
    },
    [addNode, addEdge, getIntersectingNodes, rfNodes, screenToFlowPosition]
  )

  const mermaidAppearanceConfig = useMemo(
    () =>
      resolveMermaidAppearanceConfig(displayedTheme || 'light', {
        mermaidTheme: doc?.configuration?.appearance?.mermaidTheme,
        mermaidThemeVariables: doc?.configuration?.appearance?.mermaidThemeVariables,
      }),
    [
      displayedTheme,
      doc?.configuration?.appearance?.mermaidTheme,
      doc?.configuration?.appearance?.mermaidThemeVariables,
    ]
  )

  if (!doc || isLoading) return <div className="loading">Loading Diagram...</div>

  return (
    <VisualizationShareProvider
      selectedNodeId={activeNodeDetails ? activeNodeDetails.id.toString() : selectedNodeId}
      openVisualizationShareModal={handleCopyVisualizationShareLink}
      openShareCopyModal={handleCopyShareLink}
    >
      <div
        className={`app${userPrefs.reduceMotion ? ' a11y-reduce-motion' : ''}${userPrefs.highContrast ? ' a11y-high-contrast' : ''}${embedMode ? ' app-embed' : ''}`}
        data-color-vision={userPrefs.colorVisionMode}
        data-render-theme={displayedTheme || 'light'}
        data-embed={embedMode ? '1' : undefined}
        data-share-viz-open={shareVizFullscreen ? '1' : undefined}
      >
        {!embedMode && <FPSMonitor />}
        {/* Recovery Alert omitted for now - repo handles it */}

        {activeNodeDetails && (
          <NodeDetailsModal
            title={activeNodeDetails.label}
            content={activeNodeDetails.data.description || '*No description provided*'}
            onClose={() => setActiveNodeDetails(null)}
            mermaidTheme={mermaidAppearanceConfig.theme}
            mermaidThemeVariables={mermaidAppearanceConfig.themeVariables}
            mermaidDarkMode={mermaidAppearanceConfig.darkMode}
          />
        )}

        {!sessionReadOnly && showAdvancedSettings && (
          <AdvancedSettingsModal
            preventBrowserZoom={userPrefs.preventBrowserZoom}
            onPreventBrowserZoomChange={(enabled) => updatePrefs({ preventBrowserZoom: enabled })}
            reduceMotion={userPrefs.reduceMotion}
            onReduceMotionChange={(enabled) => updatePrefs({ reduceMotion: enabled })}
            highContrast={userPrefs.highContrast}
            onHighContrastChange={(enabled) => updatePrefs({ highContrast: enabled })}
            colorVisionMode={userPrefs.colorVisionMode}
            onColorVisionModeChange={(mode) => updatePrefs({ colorVisionMode: mode })}
            initialTab={advancedSettingsInitialTab}
            onClose={() => setShowAdvancedSettings(false)}
          />
        )}

        <div className="main-content">
          <TopMenu
            readOnly={sessionReadOnly}
            statusIndicator={statusIndicator}
            onLayout={() => void handleLayout()}
            onFit={() => void fitView({ padding: 0.2 })}
            onAddNode={handleAddNode}
            onDelete={handleDeleteSelection}
            onConnect={handleConnectSelected}
            onGroup={handleToggleGroupModeExclusive}
            onFindInDescription={() => requestDescriptionFind()}
            onReplaceInDescription={() => requestDescriptionFind({ replace: true })}
            canFindInDescription={selectionCount > 0}
            onUndo={() => void undo()}
            onRedo={() => void redo()}
            onPurge={() => void handlePurge()}
            onExportJSON={() => void handleExportJSON()}
            onImportJSON={(files) => void handleImportJSON(files)}
            onShowHistory={() => setShowEventLog(true)}
            unsavedCount={doc.events.length}
            selectionCount={selectionCount}
            showMinimap={showMinimap}
            onToggleMinimap={() => updatePrefs({ showMinimap: !showMinimap })}
            availableTypes={doc.configuration?.nodeTypes || []}
            exportPlugins={pluginRegistry
              .getAllExportPlugins()
              .filter((plugin) => !sessionReadOnly || plugin.format === 'json')}
            importPlugins={pluginRegistry.getAllImportPlugins()}
            themePlugins={pluginRegistry.getAllThemePlugins()}
            tronThemesUnlocked={tronThemeAvailable}
            onExport={(format) => void handlePluginExport(format)}
            onImport={(format, files) => void handlePluginImport(format, files)}
            onOpenTypographDocument={() => void handleOpenTypographDocument()}
            onOpenTypographFolder={() => void handleOpenTypographFolder()}
            supportsFolderOpen={supportsFolderOpen}
            onOpenFromUrl={handleOpenFromUrl}
            onCopyShareLink={handleCopyShareLink}
            onExportPreferences={handleExportPreferences}
            onImportPreferences={(file) => void handleImportPreferences(file)}
            theme={displayedTheme || doc.theme}
            onThemeChange={handleThemeChange}
            background={doc.configuration?.appearance?.background || 'dots'}
            onBackgroundChange={handleBackgroundChange}
            // Filter Props
            filterText={filterText}
            onFilterChange={setFilterText}
            // Mermaid theme is now synced with global theme
            layoutAlgorithm={doc.configuration?.layout?.algorithm || 'layered'}
            onLayoutAlgorithmChange={(algo) => handleConfigChange('algorithm', algo)}
            layoutDirection={doc.configuration?.layout?.direction || 'DOWN'}
            onLayoutDirectionChange={(dir) => handleConfigChange('direction', dir)}
            edgeRouting={doc.configuration?.layout?.edgeRouting || 'ORTHOGONAL'}
            onEdgeRoutingChange={(routing) => handleConfigChange('edgeRouting', routing)}
            nodeSpacing={doc.configuration?.layout?.nodeSpacing || 80}
            onNodeSpacingChange={(s) => handleConfigChange('nodeSpacing', s)}
            layerSpacing={doc.configuration?.layout?.layerSpacing || 100}
            onLayerSpacingChange={(s) => handleConfigChange('layerSpacing', s)}
            autoLayoutOnGroup={doc.configuration?.layout?.autoLayoutOnGroup || false}
            onAutoLayoutOnGroupChange={(e) => handleConfigChange('autoLayoutOnGroup', e)}
            onStressTest={STRESS_TEST_ENABLED ? () => void handleStressTest() : undefined}
            nodeCount={doc.nodes.length}
            hideUnlinked={userPrefs.hideUnlinked}
            onToggleHideUnlinked={() => updatePrefs({ hideUnlinked: !userPrefs.hideUnlinked })}
            onOpenAdvancedSettings={(preferredTab) => {
              setAdvancedSettingsInitialTab(preferredTab ?? 'accessibility')
              setShowAdvancedSettings(true)
            }}
            hideDeleteAction={
              !isMobileViewport && (desktopPanelMode === 'full' || desktopPanelMode === 'preview')
            }
            onManageDocuments={() => setShowDocManager(true)}
            onInsertGraph={() => setShowDocPicker(true)}
          />

          {!sessionReadOnly && showDocManager && (
            <DocumentManagerModal
              onClose={() => setShowDocManager(false)}
              currentDocId={
                new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
              }
            />
          )}

          {!sessionReadOnly && showDocPicker && (
            <DocumentManagerModal
              onClose={() => setShowDocPicker(false)}
              currentDocId={
                new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
              }
              mode="select"
              onSelect={handleInsertGraphRef}
            />
          )}

          {!sessionReadOnly && showLinkedDocPicker && (
            <DocumentManagerModal
              onClose={() => {
                setShowLinkedDocPicker(false)
                setGraphRefLinkSourceId(null)
              }}
              currentDocId={
                new URLSearchParams(window.location.search).get('doc') || 'typograph-main'
              }
              mode="select"
              onSelect={(docId) => {
                if (!graphRefLinkSourceId) return
                handleInsertGraphRefLinked(docId, graphRefLinkSourceId)
              }}
            />
          )}

          <div className={`canvas-container${tronVisualsActive ? ' tron-theme' : ''}`}>
            {tronVisualsActive && (
              <TronBackground
                particleCount={120}
                showScanline={true}
                showHorizonGlow={true}
                reducedMotion={prefersReducedMotion}
                frequencyData={tronMusicActive ? frequencyData : null}
              />
            )}
            {tronMusicActive && tronAudioSrc && (
              <TronAudioControls audioSrc={tronAudioSrc} onFrequencyData={setFrequencyData} />
            )}
            <GraphCanvas
              nodes={visibleGraphElements.nodes}
              edges={visibleGraphElements.edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChangeRF}
              onNodeDragStart={onNodeDragStart}
              onNodeDrag={combinedOnNodeDrag}
              onNodeDragStop={combinedOnNodeDragStop}
              onNodeClick={onNodeClick}
              showMinimap={showMinimap}
              background={doc.configuration?.appearance?.background || 'dots'}
              preventBrowserZoom={userPrefs.preventBrowserZoom}
              readOnly={sessionReadOnly}
            />
          </div>
        </div>

        {/* Desktop QuickActionsFab - hidden on mobile */}
        {!sessionReadOnly && (
          <div className="desktop-fab-wrapper">
            <QuickActionsFab
              nodeTypes={doc.configuration?.nodeTypes || []}
              quickActionTypeIds={doc.configuration?.quickActionTypes}
              onAddNode={handleAddNode}
              onDeleteSelected={handleDeleteSelection}
              onConnect={handleToggleLinkModeExclusive}
              onConnectSelected={handleConnectSelected}
              onInsertGraphRefLinked={handleOpenLinkedGraphPicker}
              linkMode={linkMode}
              onLinkModeChange={setLinkMode}
              linkModeSelectionCount={linkModeFirstNode ? 1 : 0}
              selectionCount={selectionCount}
              hidden={isTopMenuOpen}
              groupMode={groupMode}
              onGroupModeChange={handleToggleGroupModeExclusive}
              groupModeSelectionCount={groupModeNodes.size}
              onConfirmGroup={handleConfirmGroup}
            />
          </div>
        )}

        {/* Remote URL load banner */}
        {showRemoteBanner && remoteSourceUrl && !embedMode && (
          <RemoteUrlBanner sourceUrl={remoteSourceUrl} onDismiss={dismissRemoteBanner} />
        )}

        {shareFocusWarning && (
          <ShareFocusBanner
            message={shareFocusWarning}
            onDismiss={() => setShareFocusWarning(null)}
          />
        )}

        {/* Mobile link mode banner - shows on mobile when desktop FAB is hidden */}
        {!sessionReadOnly && linkMode && (
          <LinkModeBanner
            linkModeFirstNode={linkModeFirstNode}
            onExit={() => {
              setLinkMode(false)
              setLinkModeFirstNode(null)
            }}
          />
        )}

        {/* Post-Group Creation Banner */}
        {!sessionReadOnly && showPostGroupBanner && (
          <PostGroupBanner
            onApplyLayout={() => void handleLayout()}
            onDismiss={() => setShowPostGroupBanner(false)}
          />
        )}

        {/* Mobile group mode banner - shows on mobile when desktop FAB is hidden */}
        {!sessionReadOnly && groupMode && (
          <GroupModeBanner
            groupModeNodesCount={groupModeNodes.size}
            onCancel={handleCancelGroupMode}
            onConfirm={handleConfirmGroup}
          />
        )}

        {/* Mobile control bar: View Docs + Fit View for remote share read-only. */}
        {(!sessionReadOnly || remoteSessionActive) && (
          <MobileControlBar
            readOnly={sessionReadOnly}
            nodeTypes={doc.configuration?.nodeTypes || []}
            quickActionTypeIds={doc.configuration?.quickActionTypes}
            onAddNode={handleAddNode}
            onDeleteSelected={handleDeleteSelection}
            selectionCount={selectionCount}
            panelMode={mobilePanelMode}
            onPanelModeChange={handleMobilePanelModeChange}
            linkMode={linkMode}
            onConnect={handleToggleLinkModeExclusive}
            onInsertGraphRefLinked={handleOpenLinkedGraphPicker}
            groupMode={groupMode}
            onGroup={handleToggleGroupModeExclusive}
            onViewSelectedDocs={selectedNodeId ? () => onOpenDetails(selectedNodeId) : undefined}
          />
        )}

        {/* Document editor panel — edit sessions only (read-only share uses View Docs modal). */}
        {!sessionReadOnly && (
          <RightPanel
            doc={doc as unknown as TGraphDoc} // Temporary cast until strict typing match
            domainDoc={doc}
            version={version}
            onTitleChange={handleTitleChange}
            nodes={rfNodes}
            edges={rfEdges}
            onNodeChange={updateNode}
            onEdgeChange={handleEdgeChange}
            panelMode={mobilePanelMode}
            onPanelModeChange={handleMobilePanelModeChange}
            desktopPanelMode={desktopPanelMode}
            onDesktopPanelModeChange={handleDesktopPanelModeChange}
            previewEditorSide={userPrefs.documentPreviewEditorSide}
            onPreviewEditorSideChange={(side) => updatePrefs({ documentPreviewEditorSide: side })}
            previewFocusMode={previewFocusMode}
            onPreviewFocusModeChange={handlePreviewFocusModeChange}
            isRestoringSelection={isSelectionRestorePending}
            disableWidthTransition={disablePanelTransition}
            onAddType={handleAddNodeType}
            onDeleteType={handleDeleteNodeType}
            onImportTypePack={(file) => void handleImportTypePack(file)}
            onRemoveTypePack={handleRemoveTypePack}
            onTogglePackType={handleTogglePackType}
            onExportPackOverlay={handleExportPackOverlay}
            onSetQuickActionTypes={handleSetQuickActionTypes}
            lineageMode={lineageMode}
            onShowLineage={setLineageMode}
            onExitLineage={handleExitLineageMode}
            onOpenDetails={onOpenDetails}
            onUpdateConfiguration={updateConfiguration}
          />
        )}

        {!sessionReadOnly && showEventLog && doc && (
          <EventLogViewer
            events={doc.events}
            currentIndex={doc.cursor}
            onClose={() => setShowEventLog(false)}
            onRestore={jumpTo}
            runtimeErrors={runtimeErrors}
            onClearRuntimeErrors={() => {
              clearRuntimeErrorLog()
              setRuntimeErrors([])
            }}
          />
        )}

        {diagramChooser && (
          <DiagramChooserModal
            paths={diagramChooser.paths}
            onChoose={(path) => diagramChooser.resolve(path)}
            onCancel={() => diagramChooser.resolve(null)}
          />
        )}

        {shareModalMode && (
          <ShareUrlModal
            mode={shareModalMode}
            initialUrl={shareModalMode === 'copy' ? (remoteSourceUrl ?? '') : ''}
            focus={shareModalMode === 'copy' ? pendingVisualizationShare : null}
            onClose={closeShareModal}
            onSubmit={shareModalMode === 'open' ? submitOpenFromUrl : submitCopyShareLink}
          />
        )}

        {shareVizFullscreen && (
          <ShareVisualizationFullscreen
            request={shareVizFullscreen}
            mermaidTheme={mermaidAppearanceConfig.theme}
            mermaidThemeVariables={mermaidAppearanceConfig.themeVariables}
            mermaidDarkMode={mermaidAppearanceConfig.darkMode}
            onClose={() => setShareVizFullscreen(null)}
          />
        )}
      </div>
    </VisualizationShareProvider>
  )
}
