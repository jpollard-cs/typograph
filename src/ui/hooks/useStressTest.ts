import { useCallback, useRef } from 'react'

import { Edge } from '../../modules/diagram/domain/models/Edge'
import { GraphDocument } from '../../modules/diagram/domain/models/GraphDocument'
import { Node } from '../../modules/diagram/domain/models/Node'
import { NodeData } from '../../modules/diagram/domain/models/NodeData'
import { Position } from '../../modules/diagram/domain/models/Position'
import { EdgeId, NodeId, GraphId } from '../../modules/diagram/domain/shared/EntityId'

// Cap each idle slice while still using the browser's remaining-time budget.
const MAX_NODES_PER_IDLE_SLICE = 500
const FALLBACK_IDLE_BUDGET_MS = 8

// Polyfill for requestIdleCallback (Safari doesn't support it)
const requestIdleCallback: (cb: IdleRequestCallback, options?: IdleRequestOptions) => number =
  typeof window !== 'undefined' && 'requestIdleCallback' in window
    ? window.requestIdleCallback.bind(window)
    : (cb: IdleRequestCallback) => {
        const id = window.setTimeout(() => {
          const sliceStartedAt = window.performance.now()
          cb({
            didTimeout: false,
            timeRemaining: () =>
              Math.max(0, FALLBACK_IDLE_BUDGET_MS - (window.performance.now() - sliceStartedAt)),
          })
        }, 1)
        return id
      }

const cancelIdleCallback: (id: number) => void =
  typeof window !== 'undefined' && 'cancelIdleCallback' in window
    ? window.cancelIdleCallback.bind(window)
    : (id: number) => clearTimeout(id)

export interface StressTestProgress {
  current: number
  total: number
  phase: 'creating' | 'loading' | 'complete'
}

export function useStressTest(
  replaceDocument: (doc: GraphDocument) => Promise<{ ok: true } | { ok: false; error: string }>,
  onProgress?: (progress: StressTestProgress) => void
) {
  const isRunningRef = useRef(false)
  const cancelRef = useRef<number | null>(null)

  const cancelStressTest = useCallback(() => {
    isRunningRef.current = false
    if (cancelRef.current !== null) {
      cancelIdleCallback(cancelRef.current)
      cancelRef.current = null
    }
  }, [])

  const generateStressTestGraph = useCallback(
    async (nodeCount = 1000) => {
      if (isRunningRef.current) {
        console.warn('Stress test already running')
        return
      }

      isRunningRef.current = true

      const nodes: Node[] = []
      const edges: Edge[] = []

      const rows = Math.ceil(Math.sqrt(nodeCount))
      const cols = Math.ceil(nodeCount / rows)
      const spacing = 150

      // Create nodes in batches using requestIdleCallback
      await new Promise<void>((resolve) => {
        let i = 0

        const processBatch = (deadline: IdleDeadline) => {
          if (!isRunningRef.current) {
            resolve()
            return
          }

          // Process nodes while we have time or until batch size is reached
          let batchCount = 0
          while (
            i < nodeCount &&
            batchCount < MAX_NODES_PER_IDLE_SLICE &&
            (deadline.timeRemaining() > 1 || deadline.didTimeout)
          ) {
            const row = Math.floor(i / cols)
            const col = i % cols

            const nodeId = NodeId.create()
            const positionResult = Position.create(col * spacing, row * spacing)

            if (positionResult.isSuccess()) {
              // Simplified stress test node - minimal data for performance
              const nodeDataResult = NodeData.create({
                // No description to skip markdown/mermaid processing
              })

              const nodeResult = Node.create({
                id: nodeId.toString(),
                type: 'box',
                label: `N${i}`, // Short label for performance
                position: positionResult.getValue(),
                data: nodeDataResult.isSuccess() ? nodeDataResult.getValue() : NodeData.empty(),
              })

              if (nodeResult.isSuccess()) {
                const node = nodeResult.getValue()
                nodes.push(node)

                // Connect to previous node in row (create edge)
                if (col > 0 && nodes.length > 1) {
                  const source = nodes[nodes.length - 2]
                  const edgeId = EdgeId.create()
                  const edge = new Edge(
                    edgeId,
                    source.id.toString(),
                    nodeId.toString(),
                    '', // No label
                    { color: '#555', width: 2 }
                  )
                  edges.push(edge)
                }

                // Connect to node above
                if (row > 0) {
                  const sourceIndex = nodes.length - 1 - cols
                  const source = nodes[sourceIndex]
                  if (source) {
                    const edgeId = EdgeId.create()
                    const edge = new Edge(edgeId, source.id.toString(), nodeId.toString(), '', {
                      color: '#555',
                      width: 2,
                    })
                    edges.push(edge)
                  }
                }
              }
            }

            i++
            batchCount++
          }

          // Report progress
          onProgress?.({
            current: i,
            total: nodeCount,
            phase: 'creating',
          })

          if (i < nodeCount) {
            // Schedule next batch
            cancelRef.current = requestIdleCallback(processBatch, { timeout: 100 })
          } else {
            resolve()
          }
        }

        // Start first batch
        cancelRef.current = requestIdleCallback(processBatch, { timeout: 100 })
      })

      if (!isRunningRef.current) {
        return // Cancelled
      }

      onProgress?.({
        current: nodeCount,
        total: nodeCount,
        phase: 'loading',
      })

      // Create a new GraphDocument with stress test flag
      const docResult = GraphDocument.restore({
        id: GraphId.create().toString(),
        title: 'Stress Test Graph',
        nodes,
        edges,
        events: [],
        cursor: 0,
        theme: 'light', // Light theme for performance (no WebGL)
        configuration: {
          appearance: {
            background: 'dots',
          },
        },
      })

      if (docResult.isSuccess()) {
        const replaced = await replaceDocument(docResult.getValue())
        if (!replaced.ok) {
          console.error('Failed to load stress test document:', replaced.error)
          isRunningRef.current = false
          return
        }

        onProgress?.({
          current: nodeCount,
          total: nodeCount,
          phase: 'complete',
        })
      } else {
        console.error('Failed to create stress test document:', docResult.getError())
      }

      isRunningRef.current = false
    },
    [replaceDocument, onProgress]
  )

  return { generateStressTestGraph, cancelStressTest, isRunning: isRunningRef }
}
