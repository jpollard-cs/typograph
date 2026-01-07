import { useReactFlow, useNodesState, useEdgesState, Connection } from '@xyflow/react'
import { useState, useCallback, useEffect, useMemo } from 'react'

import { EventLogViewer } from './EventLogViewer'
import { GraphCanvas } from './GraphCanvas'
import { NodeDetailsModal } from './NodeDetailsModal'
import { RightPanel } from '../RightPanel'
import { TopMenu } from './TopMenu'
import { pluginRegistry } from '../../core/plugins'
import { applyThemeToDOM, getEffectiveTheme } from '../../core/themeUtils'
import { isMermaidTheme } from '../../core/typeGuards'
import { GraphDocumentMapper } from '../../modules/diagram/infrastructure/mappers/GraphDocumentMapper'
import { useDragGrouping } from '../handlers/useDragGrouping'
import { useExportHandlers } from '../handlers/useExportHandlers'
import { useGroupModeHandlers } from '../handlers/useGroupModeHandlers'
import { useImportHandlers } from '../handlers/useImportHandlers'
import { useLayoutHandlers } from '../handlers/useLayoutHandlers'
import { useLinkModeHandlers } from '../handlers/useLinkModeHandlers'
import { useNodeHandlers } from '../handlers/useNodeHandlers'
import { useThemeHandlers } from '../handlers/useThemeHandlers'
import { useGraphDocument } from '../hooks/useGraphDocument'
import { useGraphSync } from '../hooks/useGraphSync'
import { useGroupAutoResize } from '../hooks/useGroupAutoResize'
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts'

import type { AppNode, AppEdge } from '../../types/reactflow'

export function Shell() {
  const { fitView } = useReactFlow()

  // New Domain Hook
  const {
    doc,
    version,
    nodes: _domainNodes,
    addNode: domainAddNode,
    addEdge: domainAddEdge,
    removeEdge: _domainRemoveEdge,
    updateEdge: domainUpdateEdge,
    moveNode: _domainMoveNode,
    removeNode: domainRemoveNode,
    removeNodes: domainRemoveNodes,
    save: _domainSave,
    undo: domainUndo,
    redo: domainRedo,
    jumpTo: _domainJumpTo,
    updateNode: domainUpdateNode,
    updateConfiguration: domainUpdateConfiguration,
    updateTheme: domainUpdateTheme,
    applyLayout: domainApplyLayout,
    replaceDocument: domainReplaceDocument,
  } = useGraphDocument()

  // --- Theme Sync ---
  const theme = getEffectiveTheme(doc?.theme)
  useEffect(() => {
    applyThemeToDOM(theme)
  }, [theme])

  const [nodes, setNodes, onNodesChangeRF] = useNodesState<AppNode>([])
  const [edges, setEdges, onEdgesChangeRF] = useEdgesState<AppEdge>([])

  console.log('Shell: render', { docExists: !!doc, rfNodes: nodes.length, version })

  // --- Handlers ---
  const { handleExportJSON, handlePluginExport } = useExportHandlers({
    doc,
    rfNodes: nodes,
    rfEdges: edges,
  })

  const { handleImportJSON, handlePluginImport } = useImportHandlers({
    domainReplaceDocument,
  })

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files?.[0]) {
        void handleImportJSON(e.target.files[0])
      }
    },
    [handleImportJSON]
  )

  const {
    handleAddNode: _handleAddNodeLogic,
    handleDeleteSelection,
    addNeighborWrapper,
    deleteNodeWrapper,
    selectionCount: _nodeSelectionCount,
  } = useNodeHandlers({
    doc,
    domainAddNode,
    domainRemoveNode,
    domainRemoveNodes,
    domainAddEdge,
    rfNodes: nodes,
  })

  // Custom Add Node Handler
  const [showNodeTypes, setShowNodeTypes] = useState(false)

  const handleAddNode = useCallback(
    (type: string) => {
      _handleAddNodeLogic(type)
      setShowNodeTypes(false)
    },
    [_handleAddNodeLogic]
  )

  const handleNodeTypeClick = handleAddNode

  const { handleLayout, handleFitView: _handleFitView } = useLayoutHandlers({
    doc,
    domainApplyLayout,
    domainUpdateNode,
  })

  // Use local fit view wrapper if needed or expose from hook
  const handleFitView = useCallback(() => {
    void fitView({ padding: 0.2 })
  }, [fitView])

  // --- Panel State ---
  const [rightPanelOpen, setRightPanelOpen] = useState(true)
  const [detailsNodeId, setDetailsNodeId] = useState<string | null>(null)
  const [showEventLog, setShowEventLog] = useState(false)
  const [showMinimap, setShowMinimap] = useState(true)
  const [desktopPanelMode, setDesktopPanelMode] = useState<'quarter' | 'half' | 'hidden' | 'full'>(
    'quarter'
  )

  // --- Link Mode ---
  const { linkMode, linkModeFirstNode, handleStartLinkMode, handleLinkModeTap, setLinkMode } =
    useLinkModeHandlers({
      domainAddEdge,
    })

  const { handleThemeChange, handleBackgroundChange, handleMermaidThemeChange } = useThemeHandlers({
    doc,
    domainUpdateTheme,
    domainUpdateConfiguration,
  })

  const { onNodeDragStart, onNodeDrag, onNodeDragStop } = useDragGrouping({
    domainUpdateNode,
    getRFNodes: () => nodes,
  })

  const { onNodeDrag: onGroupResize, onNodeDragStop: onGroupResizeStop } = useGroupAutoResize({
    domainUpdateNode,
    getRFNodes: () => nodes,
    nodes,
  })

  // --- Group Mode ---
  const [showPostGroupBanner, setShowPostGroupBanner] = useState(false)

  const {
    groupMode,
    groupModeNodes,
    handleToggleGroupMode,
    handleGroupModeTap,
    handleConfirmGroup,
    handleCancelGroupMode,
  } = useGroupModeHandlers({
    domainAddNode,
    domainUpdateNode,
    getRFNodes: () => nodes,
    onGroupCreated: () => {
      // Check if auto-layout is enabled
      const autoLayout = doc?.configuration?.layout?.autoLayoutOnGroup

      if (autoLayout) {
        // Apply layout immediately
        handleLayout()
      } else {
        // Show banner
        setShowPostGroupBanner(true)
        // Auto-hide after 5 seconds
        setTimeout(() => setShowPostGroupBanner(false), 8000)
      }
    },
  })

  // Update keyboard shortcuts to handle Escape for Group Mode
  useKeyboardShortcuts({
    handleUndo: domainUndo,
    handleRedo: domainRedo,
    handleEscape: () => {
      if (groupMode) {
        handleCancelGroupMode()
      } else {
        setNodes((nds) => nds.map((n) => ({ ...n, selected: false })))
        setEdges((eds) => eds.map((e) => ({ ...e, selected: false })))
      }
    },
  })

  const onConnect = useCallback(
    (params: Connection) => {
      if (params.source && params.target) {
        domainAddEdge(params.source, params.target)
      }
    },
    [domainAddEdge]
  )

  // --- Graph Sync ---
  // --- Graph Sync ---
  const { onNodesChange, onEdgesChange } = useGraphSync({
    doc,
    nodes,
    setNodes,
    edges,
    setEdges,
    onNodesChangeRF,
    onEdgesChangeRF,
    handlers: {
      addNeighborWrapper,
      deleteNodeWrapper,
      handleStartLinkMode,
      handleLinkModeTap,
      handleNodeTypeClick,
    },
    uiState: {
      linkMode,
      handleStartLinkMode,
      setDetailsNodeId,
      showNodeTypes: desktopPanelMode !== 'hidden',
      linkModeFirstNode: null,
      setShowNodeTypes: () => {}, // No-op or provide actual setter if needed
    },
  })

  /*
  const onNodesChange = onNodesChangeRF
  const onEdgesChange = onEdgesChangeRF
  */

  const selection = useMemo(() => {
    return {
      nodes: nodes.filter((n) => n.selected),
      edges: edges.filter((e) => e.selected),
    }
  }, [nodes, edges])

  // --- View ---
  const detailsNode = detailsNodeId ? nodes.find((n) => n.id === detailsNodeId) : null
  const selectionCount = selection.nodes.length + selection.edges.length

  // Helper for safe config access
  const config = doc?.configuration
  const appearance = config?.appearance || {}
  const layout = config?.layout || {}

  return (
    <div className="app">
      <div className="main-content">
        <TopMenu
          onLayout={() => void handleLayout()}
          onFit={handleFitView}
          onAddNode={handleAddNode}
          onDelete={handleDeleteSelection}
          onConnect={() => {
            if (selection.nodes.length === 2) {
              domainAddEdge(selection.nodes[0].id, selection.nodes[1].id)
            } else {
              setLinkMode(true)
            }
          }}
          onGroup={handleToggleGroupMode}
          onUndo={domainUndo}
          onRedo={domainRedo}
          onPurge={() => {
            if (confirm('This will delete all your diagrams. Are you sure?')) {
              domainRemoveNodes(nodes.map((n) => n.id))
            }
          }}
          onExportJSON={handleExportJSON}
          onExportSnapshot={() => {}} // TODO: implement snapshot
          onImportJSON={(file) => {
            void handleImportJSON(file)
          }}
          onShowHistory={() => setShowEventLog(true)}
          unsavedCount={doc?.events?.length || 0}
          selectionCount={selectionCount}
          showMinimap={showMinimap}
          onToggleMinimap={() => setShowMinimap(!showMinimap)}
          availableTypes={(config?.nodeTypes || []).map((t) => ({
            type: t.type,
            label: t.label || t.type,
            icon: t.icon,
          }))}
          // Theme Props
          theme={doc?.theme || 'light'}
          onThemeChange={handleThemeChange}
          background={appearance.background || 'dots'}
          onBackgroundChange={handleBackgroundChange}
          mermaidTheme={appearance.mermaidTheme || 'default'}
          onMermaidThemeChange={handleMermaidThemeChange}
          // Layout Props
          layoutAlgorithm={layout.algorithm || 'layered'}
          onLayoutAlgorithmChange={(algo) =>
            domainUpdateConfiguration({ layout: { ...layout, algorithm: algo } })
          }
          layoutDirection={layout.direction || 'DOWN'}
          onLayoutDirectionChange={(dir) =>
            domainUpdateConfiguration({ layout: { ...layout, direction: dir } })
          }
          edgeRouting={layout.edgeRouting || 'ORTHOGONAL'}
          onEdgeRoutingChange={(routing) =>
            domainUpdateConfiguration({ layout: { ...layout, edgeRouting: routing } })
          }
          nodeSpacing={layout.nodeSpacing}
          onNodeSpacingChange={(spacing) =>
            domainUpdateConfiguration({ layout: { ...layout, nodeSpacing: spacing } })
          }
          layerSpacing={layout.layerSpacing}
          // Plugin Props
          exportPlugins={pluginRegistry.getAllExportPlugins()}
          importPlugins={pluginRegistry.getAllImportPlugins()}
          onExport={handlePluginExport}
          onImport={handlePluginImport}
        />

        <GraphCanvas
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={(e, node, nodes) => {
            onNodeDrag(e, node, nodes)
            onGroupResize(e, node, nodes)
          }}
          onNodeDragStop={(e, node, nodes) => {
            onNodeDragStop(e, node, nodes)
            onGroupResizeStop(e, node, nodes)
            domainUpdateNode(node.id, { position: node.position })
          }}
          onPaneClick={() => {
            setNodes((nds) => nds.map((n) => ({ ...n, selected: false })))
            setEdges((eds) => eds.map((e) => ({ ...e, selected: false })))
          }}
          onNodeClick={(_, node) => {
            if (linkMode) {
              if (linkModeFirstNode && linkModeFirstNode !== node.id) {
                handleLinkModeTap(node.id)
              }
            } else if (groupMode) {
              handleGroupModeTap(node.id)
            }
          }}
          nodeTypes={doc?.configuration?.nodeTypes || []}
          handleAddNode={handleAddNode}
          handleDeleteSelection={handleDeleteSelection}
          selectionCount={selectionCount}
          rightPanelOpen={desktopPanelMode !== 'hidden'}
          setRightPanelOpen={(open) => setDesktopPanelMode(open ? 'quarter' : 'hidden')}
          linkMode={linkMode}
          linkModeFirstNode={linkModeFirstNode}
          handleStartLinkMode={() => handleStartLinkMode('')}
          setLinkMode={setLinkMode}
          showMinimap={showMinimap}
          // Group Props
          groupMode={groupMode}
          onGroupModeChange={handleToggleGroupMode}
          groupModeSelectionCount={groupModeNodes.size}
          onConfirmGroup={handleConfirmGroup}
        />
      </div>

      {/* Mobile link mode banner - shows on mobile when desktop FAB is hidden */}
      {linkMode && (
        <div className="mobile-link-mode-banner">
          <div
            className="mobile-link-mode-badge"
            onClick={() => {
              setLinkMode(false)
              setLinkModeFirstNode(null)
            }}
            title="Tap to exit link mode"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span className="mobile-link-mode-text">
              {linkModeFirstNode ? '1/2 - Tap target node' : 'Link Mode - Tap 2 nodes'}
            </span>
          </div>
        </div>
      )}

      {/* Post-Group Creation Banner */}
      {showPostGroupBanner && (
        <div className="post-group-banner">
          <div className="post-group-content">
            <span className="post-group-icon">✅</span>
            <span className="post-group-text">Group created</span>
            <button
              className="post-group-action"
              onClick={() => {
                void handleLayout()
                setShowPostGroupBanner(false)
              }}
            >
              Apply Layout
            </button>
            <button className="post-group-close" onClick={() => setShowPostGroupBanner(false)}>
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Mobile group mode banner - shows on mobile when desktop FAB is hidden */}
      {groupMode && (
        <div className="mobile-group-mode-banner">
          <div
            className="mobile-group-mode-badge"
            onClick={handleCancelGroupMode}
            title="Tap to exit group mode"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span className="mobile-group-mode-text">
              {groupModeNodes.size < 2
                ? `Group Mode - Select ${2 - groupModeNodes.size} more`
                : `${groupModeNodes.size} selected`}
            </span>
          </div>
          {groupModeNodes.size >= 2 && (
            <button className="mobile-group-confirm-btn" onClick={handleConfirmGroup}>
              ✓ Create Group
            </button>
          )}
        </div>
      )}

      {desktopPanelMode !== 'hidden' && doc && (
        <RightPanel
          doc={GraphDocumentMapper.toDTO(doc)}
          domainDoc={doc}
          version={version}
          onTitleChange={(title) => domainUpdateConfiguration({ title })}
          nodes={nodes}
          edges={edges}
          onNodeChange={(id, patch) => domainUpdateNode(id, patch)}
          onEdgeChange={(id, patch) => domainUpdateEdge(id, patch)}
          onAddType={(t) => {
            const currentTypes = doc.configuration?.nodeTypes || []
            domainUpdateConfiguration({ nodeTypes: [...currentTypes, t] })
          }}
          onDeleteType={(typeId) => {
            const currentTypes = doc.configuration?.nodeTypes || []
            domainUpdateConfiguration({
              nodeTypes: currentTypes.filter((t) => t.type !== typeId),
            })
          }}
          panelMode={desktopPanelMode !== 'hidden' ? 'half' : 'hidden'}
          onPanelModeChange={(mode) => {
            // If mobile/responsive wants to change mode, acceptable
          }}
          desktopPanelMode={desktopPanelMode}
          onDesktopPanelModeChange={setDesktopPanelMode}
        />
      )}

      <input
        type="file"
        id="file-input"
        className="hidden"
        accept=".json"
        onChange={handleFileSelect}
      />

      {detailsNode && (
        <NodeDetailsModal
          title={detailsNode.data.label || 'Details'}
          content={detailsNode.data.description || ''}
          mermaidTheme={
            isMermaidTheme(detailsNode.data.mermaidTheme)
              ? detailsNode.data.mermaidTheme
              : undefined
          }
          mermaidThemeVariables={detailsNode.data.mermaidThemeVariables}
          onClose={() => setDetailsNodeId(null)}
        />
      )}

      {showEventLog && (
        <EventLogViewer
          events={doc?.events || []}
          currentIndex={doc?.cursor}
          onClose={() => setShowEventLog(false)}
          onRestore={(id) => {
            void _domainJumpTo(id)
          }}
        />
      )}
    </div>
  )
}
