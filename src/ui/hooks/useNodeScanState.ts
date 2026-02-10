import { useStore } from '@xyflow/react'
import { useState, useEffect, useRef } from 'react'

import { useScanlineStore, type ScanlinePosition } from '../TronSceneContext'

import type { ReactFlowState } from '@xyflow/react'

function shallow(objA: any, objB: any) {
  if (Object.is(objA, objB)) {
    return true
  }
  if (typeof objA !== 'object' || objA === null || typeof objB !== 'object' || objB === null) {
    return false
  }
  const keysA = Object.keys(objA)
  const keysB = Object.keys(objB)
  if (keysA.length !== keysB.length) {
    return false
  }
  for (let i = 0; i < keysA.length; i++) {
    if (
      !Object.prototype.hasOwnProperty.call(objB, keysA[i]) ||
      !Object.is(objA[keysA[i]], objB[keysA[i]])
    ) {
      return false
    }
  }
  return true
}

interface ScanState {
  isScanning: boolean
  progress: number
  wasScanned: boolean
}

// Selector to get node position and dimensions - using O(1) lookup
const nodeSelector = (nodeId: string) => (state: ReactFlowState) => {
  // Use nodeLookup if available (newer React Flow versions)
  // Fallback to nodes.find for compatibility, but assume lookup exists in this project context if modern
  // Note: react-flow 12+ usually has nodeLookup. If not, we fall back to array find but optimistically.

  const node = state.nodeLookup?.get(nodeId) || state.nodes.find((n) => n.id === nodeId)

  if (!node) return null

  // Try to get measured dimensions, fallback to 100px default
  const height = node.measured?.height || node.height || 100

  return {
    y: node.position.y,
    height,
  }
}

// Dummy selector that returns null to avoid expensive logic when disabled
const nullSelector = () => null

/**
 * Hook to determine if a node is currently being scanned by the Tron scanline
 * and calculate the scan progress
 */
export function useNodeScanState(nodeId: string): ScanState {
  const store = useScanlineStore()

  // OPTIMIZATION: If no scanline store (not in Tron theme), don't even subscribe to React Flow store
  // We pass a null selector in that case which is very cheap
  const activeSelector = store ? nodeSelector(nodeId) : nullSelector

  // Use shallow comparison to avoid re-renders if pos/height haven't changed
  const nodeData = useStore(activeSelector, shallow)

  const [scanState, setScanState] = useState({ isScanning: false, progress: 0 })
  const [wasScanned, setWasScanned] = useState(false)

  // Use ref for nodeData to avoid re-subscribing on every update
  const nodeDataRef = useRef(nodeData)
  nodeDataRef.current = nodeData

  const prevIsScanning = useRef(false)
  const scanExitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    // Skip subscription entirely if no scanline store (non-Tron themes)
    if (!store) return

    const unsubscribe = store.subscribe((pos: ScanlinePosition) => {
      const data = nodeDataRef.current
      if (!data) return

      const scanZoneHeight = 60
      const nodeTop = data.y
      const height = data.height
      const nodeBottom = nodeTop + height
      const scanTop = pos.screenY - scanZoneHeight / 2
      const scanBottom = pos.screenY + scanZoneHeight / 2

      // Check if scanline overlaps with node
      const isScanning = nodeBottom > scanTop && nodeTop < scanBottom

      let progress = 0
      if (isScanning) {
        progress = (pos.screenY - nodeTop) / (height + scanZoneHeight)
        progress = Math.max(0, Math.min(1, progress))
      }

      // Only invoke state update if values changed
      // This prevents re-renders for nodes NOT being scanned (isScanning stays false)
      setScanState((prev) => {
        if (prev.isScanning !== isScanning || Math.abs(prev.progress - progress) > 0.01) {
          return { isScanning, progress }
        }
        return prev
      })

      // Track exit for pulse effect
      if (prevIsScanning.current && !isScanning) {
        setWasScanned(true)
        if (scanExitTimeoutRef.current !== null) {
          clearTimeout(scanExitTimeoutRef.current)
        }
        scanExitTimeoutRef.current = setTimeout(() => {
          setWasScanned(false)
          scanExitTimeoutRef.current = null
        }, 600)
      }
      prevIsScanning.current = isScanning
    })

    return () => {
      if (scanExitTimeoutRef.current !== null) {
        clearTimeout(scanExitTimeoutRef.current)
        scanExitTimeoutRef.current = null
      }
      unsubscribe()
    }
  }, [store])

  return { ...scanState, wasScanned }
}
