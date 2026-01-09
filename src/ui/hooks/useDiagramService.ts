import { useState, useEffect, useMemo } from 'react'

import { DiagramService } from '../../modules/diagram/application/services/DiagramService'

/**
 * React hook to use DiagramService with automatic re-rendering
 *
 * This hook:
 * - Subscribes to service changes
 * - Forces re-render when document changes
 * - Automatically unsubscribes on unmount
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const service = useDiagramService(diagramService)
 *   const title = service.getTitle()
 *   const nodes = service.getNodes()
 *
 *   return <div>{title}: {nodes.length} nodes</div>
 * }
 * ```
 */
export function useDiagramService(service: DiagramService) {
  const [version, setVersion] = useState(service.getVersion())

  useEffect(() => {
    // Subscribe to changes
    const unsubscribe = service.subscribe(() => {
      setVersion(service.getVersion())
    })

    // Cleanup on unmount
    return unsubscribe
  }, [service])

  // Return the service itself - React will re-render when version changes
  // eslint-disable-next-line react-hooks/exhaustive-deps -- version triggers re-render on service updates
  return useMemo(() => service, [service, version])
}
