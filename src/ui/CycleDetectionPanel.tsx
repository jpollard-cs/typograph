import { useReactFlow } from '@xyflow/react'
import { useCallback, useMemo } from 'react'

import styles from './styles/cycle-detection.module.css'
import { GraphDocument } from '../modules/diagram/domain/models/GraphDocument'

interface CycleDetectionPanelProps {
  doc: GraphDocument | null
  version?: number // Optional, used to trigger re-renders when graph changes
}

/**
 * CycleDetectionPanel - Shows graph topology information and cycle detection
 * Receives doc as prop to ensure reactivity from parent's version state
 */
export function CycleDetectionPanel({ doc, version = 0 }: CycleDetectionPanelProps) {
  const { setNodes, setEdges } = useReactFlow()

  // Use version as dependency to force recomputation when graph changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cycles = useMemo(() => doc?.cycles || [], [version, doc])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const isAcyclic = useMemo(() => doc?.isAcyclic ?? true, [version, doc])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sccs = useMemo(() => doc?.stronglyConnectedComponents || [], [version, doc])

  const highlightCycle = useCallback(
    (cycle: string[]) => {
      if (!doc) return

      const cycleSet = new Set(cycle)
      const cycleEdges = new Set<string>()

      // Find all edges that are part of this cycle
      doc.edges.forEach((edge) => {
        if (cycleSet.has(edge.source) && cycleSet.has(edge.target)) {
          cycleEdges.add(edge.id.toString())
        }
      })

      // Apply cycle-node class to nodes in the cycle
      setNodes((nodes) =>
        nodes.map((node) => ({
          ...node,
          className: cycleSet.has(node.id)
            ? `${node.className || ''} cycle-node`.trim()
            : (node.className || '').replace('cycle-node', '').trim(),
        }))
      )

      // Apply cycle-edge class to edges in the cycle
      setEdges((edges) =>
        edges.map((edge) => ({
          ...edge,
          className: cycleEdges.has(edge.id)
            ? `${edge.className || ''} cycle-edge`.trim()
            : (edge.className || '').replace('cycle-edge', '').trim(),
        }))
      )
    },
    [doc, setNodes, setEdges]
  )

  const clearHighlight = useCallback(() => {
    // Remove cycle classes from all nodes and edges
    setNodes((nodes) =>
      nodes.map((node) => ({
        ...node,
        className: (node.className || '').replace('cycle-node', '').trim(),
      }))
    )
    setEdges((edges) =>
      edges.map((edge) => ({
        ...edge,
        className: (edge.className || '').replace('cycle-edge', '').trim(),
      }))
    )
  }, [setNodes, setEdges])

  if (!doc) return null

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h3 className={styles.title}>Graph Topology</h3>
      </div>

      <div className={styles.content}>
        {/* DAG Status */}
        <div className={styles.section}>
          <div className={styles['section-title']}>Structure</div>
          <div className={styles.badge}>
            {isAcyclic ? (
              <span className={`${styles.status} ${styles.success}`}>✓ Acyclic (DAG)</span>
            ) : (
              <span className={`${styles.status} ${styles.warning}`}>↻ Contains Cycles</span>
            )}
          </div>
          {isAcyclic && (
            <div className={styles.description}>
              Directed Acyclic Graph - supports topological sorting and dependency resolution
            </div>
          )}
        </div>

        {/* Cycle Detection */}
        {cycles.length > 0 && (
          <div className={styles.section}>
            <div className={styles['section-title']}>
              Detected Cycles ({cycles.length}
              {cycles.length >= 20 ? '+' : ''})
            </div>
            {cycles.length >= 20 && (
              <div className={styles.description}>
                Showing first 20 cycles (performance limit). Graph contains additional cycles.
              </div>
            )}
            <div className={styles['cycle-list']}>
              {cycles.map((cycle, index) => (
                <div key={index} className={styles['cycle-item']}>
                  <div className={styles['cycle-path']}>
                    {cycle.map((nodeId, i) => (
                      <span key={i}>
                        {i > 0 && <span className={styles.arrow}>→</span>}
                        <code className={styles['node-id']}>{nodeId}</code>
                      </span>
                    ))}
                  </div>
                  <button
                    className={styles.btn}
                    onClick={() => highlightCycle(cycle)}
                    title="Highlight cycle in diagram"
                  >
                    Show
                  </button>
                </div>
              ))}
            </div>
            <button
              className={styles['btn-clear']}
              onClick={clearHighlight}
              title="Clear all highlights"
            >
              Clear Highlights
            </button>
            <div className={styles.info}>
              💡 Cycles indicate feedback loops or bidirectional relationships
            </div>
          </div>
        )}

        {/* Strongly Connected Components */}
        {sccs.length > 0 && (
          <div className={styles.section}>
            <div className={styles['section-title']}>
              Strongly Connected Components ({sccs.length})
            </div>
            <div className={styles.description}>
              Groups of nodes where every node can reach every other node in the group
            </div>
            <div className={styles['scc-list']}>
              {sccs.map((component, index) => (
                <div key={index} className={styles['scc-item']}>
                  <div className={styles['scc-label']}>Component {index + 1}</div>
                  <div className={styles['scc-nodes']}>
                    {component.map((nodeId, i) => (
                      <code key={i} className={styles['node-id']}>
                        {nodeId}
                      </code>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stats */}
        <div className={styles.section}>
          <div className={styles['section-title']}>Graph Statistics</div>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span className={styles['stat-label']}>Nodes:</span>
              <span className={styles['stat-value']}>{doc.nodes.length}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles['stat-label']}>Edges:</span>
              <span className={styles['stat-value']}>{doc.edges.length}</span>
            </div>
            <div className={styles.stat}>
              <span className={styles['stat-label']}>Cycles:</span>
              <span className={styles['stat-value']}>{cycles.length}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
