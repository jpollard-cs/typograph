import { useStore } from '@xyflow/react'
import { useState, useEffect, useRef } from 'react'

import { useScanlinePosition } from '../TronScene'

import type { ReactFlowState } from '@xyflow/react'

interface ScanState {
  isScanning: boolean
  progress: number
  wasScanned: boolean
}

// Selector to get node position and dimensions
const nodeSelector = (nodeId: string) => (state: ReactFlowState) => {
  const node = state.nodes.find((n) => n.id === nodeId)
  if (!node) return null

  // Try to get measured dimensions, fallback to 100px default
  const height = (node as any).measured?.height || (node as any).height || 100

  return {
    y: node.position.y,
    height,
  }
}

/**
 * Hook to determine if a node is currently being scanned by the Tron scanline
 * and calculate the scan progress
 */
export function useNodeScanState(nodeId: string): ScanState {
  const scanlinePos = useScanlinePosition()
  const nodeData = useStore(nodeSelector(nodeId))
  const [wasScanned, setWasScanned] = useState(false)
  const prevIsScanning = useRef(false)

  const scanZoneHeight = 60 // pixels - how tall the "scan zone" is
  const nodeTop = nodeData?.y || 0
  const nodeBottom = (nodeData?.y || 0) + (nodeData?.height || 100)
  const scanTop = scanlinePos.screenY - scanZoneHeight / 2
  const scanBottom = scanlinePos.screenY + scanZoneHeight / 2

  // Check if scanline overlaps with node
  const isScanning = nodeData ? nodeBottom > scanTop && nodeTop < scanBottom : false

  // Calculate scan progress (0 = just entering, 0.5 = middle, 1 = exiting)
  let progress = 0
  if (isScanning && nodeData) {
    progress = (scanlinePos.screenY - nodeTop) / (nodeData.height + scanZoneHeight)
    progress = Math.max(0, Math.min(1, progress))
  }

  // Track when scan exits a node to trigger the "detected" pulse animation
  useEffect(() => {
    // Scan just finished passing this node
    if (prevIsScanning.current && !isScanning) {
      setWasScanned(true)
      // Remove class after animation completes
      const timer = setTimeout(() => setWasScanned(false), 600)
      return () => clearTimeout(timer)
    }
    prevIsScanning.current = isScanning
  }, [isScanning])

  return { isScanning, progress, wasScanned }
}
