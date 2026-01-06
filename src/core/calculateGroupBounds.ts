/**
 * Core utility for calculating bounding boxes for group nodes based on their children.
 * This ensures groups automatically size themselves to contain all child nodes with proper padding.
 */

export interface GroupBounds {
  /** Calculated width of the group */
  width: number
  /** Calculated height of the group */
  height: number
  /** Minimum X coordinate of all children (relative to parent) */
  minX: number
  /** Minimum Y coordinate of all children (relative to parent) */
  minY: number
  /** Maximum X coordinate of all children (relative to parent) */
  maxX: number
  /** Maximum Y coordinate of all children (relative to parent) */
  maxY: number
}

export interface ChildNodeBounds {
  /** Position of the child node relative to its parent */
  position: { x: number; y: number }
  /** Width of the child node (defaults to 100 if not provided) */
  width?: number
  /** Height of the child node (defaults to 60 if not provided) */
  height?: number
}

/**
 * Calculate the bounding box required to contain all child nodes with padding.
 *
 * @param childNodes - Array of child nodes with position and dimensions
 * @param padding - Padding to add around all children (default: 20)
 * @param minWidth - Minimum width for the group (default: 200)
 * @param minHeight - Minimum height for the group (default: 150)
 * @returns GroupBounds object with calculated dimensions and coordinates
 *
 * @example
 * ```typescript
 * const children = [
 *   { position: { x: 10, y: 10 }, width: 100, height: 60 },
 *   { position: { x: 150, y: 80 }, width: 100, height: 60 }
 * ]
 * const bounds = calculateGroupBounds(children, 20)
 * // Returns: { width: 280, height: 180, minX: 10, minY: 10, maxX: 250, maxY: 140 }
 * ```
 */
export function calculateGroupBounds(
  childNodes: ChildNodeBounds[],
  padding: number = 20,
  minWidth: number = 200,
  minHeight: number = 150
): GroupBounds {
  // Handle empty groups - return minimum dimensions
  if (!childNodes || childNodes.length === 0) {
    return {
      width: minWidth,
      height: minHeight,
      minX: 0,
      minY: 0,
      maxX: minWidth,
      maxY: minHeight,
    }
  }

  // Default dimensions for nodes without explicit size
  const DEFAULT_NODE_WIDTH = 100
  const DEFAULT_NODE_HEIGHT = 60

  // Calculate bounding box by finding min/max coordinates
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  childNodes.forEach((child) => {
    const nodeWidth = child.width ?? DEFAULT_NODE_WIDTH
    const nodeHeight = child.height ?? DEFAULT_NODE_HEIGHT

    const x = child.position.x
    const y = child.position.y
    const right = x + nodeWidth
    const bottom = y + nodeHeight

    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, right)
    maxY = Math.max(maxY, bottom)
  })

  // Calculate dimensions with padding
  // Note: We use padding on all sides, so total width/height includes 2x padding
  const width = Math.max(maxX - minX + 2 * padding, minWidth)
  const height = Math.max(maxY - minY + 2 * padding, minHeight)

  return {
    width,
    height,
    minX,
    minY,
    maxX,
    maxY,
  }
}

/**
 * Calculate group bounds for children positioned in absolute coordinates.
 * Converts absolute child positions to parent-relative coordinates before calculation.
 *
 * @param childNodes - Array of child nodes with absolute positions
 * @param groupPosition - Position of the group in absolute coordinates
 * @param padding - Padding to add around all children (default: 20)
 * @param minWidth - Minimum width for the group (default: 200)
 * @param minHeight - Minimum height for the group (default: 150)
 * @returns GroupBounds object with calculated dimensions
 */
export function calculateGroupBoundsAbsolute(
  childNodes: Array<{ position: { x: number; y: number }; width?: number; height?: number }>,
  groupPosition: { x: number; y: number },
  padding: number = 20,
  minWidth: number = 200,
  minHeight: number = 150
): GroupBounds {
  // Convert absolute positions to parent-relative
  const relativeChildren: ChildNodeBounds[] = childNodes.map((child) => ({
    position: {
      x: child.position.x - groupPosition.x,
      y: child.position.y - groupPosition.y,
    },
    width: child.width,
    height: child.height,
  }))

  return calculateGroupBounds(relativeChildren, padding, minWidth, minHeight)
}
