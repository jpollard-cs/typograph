/**
 * Web Worker for ELK Layout Calculations
 *
 * Runs ELK layout off the main thread to prevent UI freezing
 * when calculating layouts for large graphs.
 */
import ELK, { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk.bundled.js'

const elk = new ELK()

// Message types for worker communication
interface LayoutRequest {
  type: 'layout'
  id: string
  graph: {
    id: string
    layoutOptions: Record<string, string>
    children: ElkNode[]
    edges: ElkExtendedEdge[]
  }
}

interface LayoutResponse {
  type: 'layout-result'
  id: string
  success: boolean
  result?: ElkNode
  error?: string
}

// Handle incoming messages
self.onmessage = async (event: MessageEvent<LayoutRequest>) => {
  const { type, id, graph } = event.data

  if (type !== 'layout') {
    return
  }

  try {
    const result = await elk.layout(graph)

    const response: LayoutResponse = {
      type: 'layout-result',
      id,
      success: true,
      result,
    }

    self.postMessage(response)
  } catch (error) {
    const response: LayoutResponse = {
      type: 'layout-result',
      id,
      success: false,
      error: error instanceof Error ? error.message : 'Unknown layout error',
    }

    self.postMessage(response)
  }
}

// Signal that worker is ready
self.postMessage({ type: 'ready' })

export {} // Make this a module
