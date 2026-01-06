/**
 * Group Containment Utilities
 *
 * Pure functions for calculating overlap, containment, and required
 * expansion for group nodes.
 */

export interface Bounds {
  x: number
  y: number
  width: number
  height: number
}

export interface ExpansionDeltas {
  left: number // Positive = expand left (requires position shift)
  right: number // Positive = expand right
  top: number // Positive = expand up (requires position shift)
  bottom: number // Positive = expand down
}

/**
 * Calculate what percentage of the child's area overlaps with the group's content area.
 *
 * @param childBounds - The child's bounds in the parent's local coordinate system
 * @param groupContentBounds - The group's content area bounds (excluding header)
 * @returns A number between 0 and 1 representing the overlap percentage
 */
export function calculateOverlapPercentage(
  childBounds: Bounds,
  groupContentBounds: Bounds
): number {
  const childArea = childBounds.width * childBounds.height
  if (childArea <= 0) return 1 // Edge case: zero-size child is "inside"

  // Calculate overlap rectangle
  const overlapX1 = Math.max(childBounds.x, groupContentBounds.x)
  const overlapY1 = Math.max(childBounds.y, groupContentBounds.y)
  const overlapX2 = Math.min(
    childBounds.x + childBounds.width,
    groupContentBounds.x + groupContentBounds.width
  )
  const overlapY2 = Math.min(
    childBounds.y + childBounds.height,
    groupContentBounds.y + groupContentBounds.height
  )

  const overlapWidth = Math.max(0, overlapX2 - overlapX1)
  const overlapHeight = Math.max(0, overlapY2 - overlapY1)
  const overlapArea = overlapWidth * overlapHeight

  return overlapArea / childArea
}

/**
 * Determine if a child should be detached from its parent group.
 *
 * @param overlapPercent - The overlap percentage (0 to 1)
 * @param threshold - The minimum overlap required to stay in group (default 0.5 = 50%)
 * @returns true if the child should be detached
 */
export function shouldDetach(overlapPercent: number, threshold = 0.5): boolean {
  return overlapPercent < threshold
}

/**
 * Calculate how much the group needs to expand in each direction to contain a child.
 *
 * @param childBounds - The child's bounds in parent's local coordinates
 * @param groupContentBounds - The group's content area bounds
 * @param padding - Padding to add around the child (default 40)
 * @returns ExpansionDeltas indicating required expansion in each direction
 */
export function calculateRequiredExpansion(
  childBounds: Bounds,
  groupContentBounds: Bounds,
  padding = 40
): ExpansionDeltas {
  const childLeft = childBounds.x
  const childRight = childBounds.x + childBounds.width
  const childTop = childBounds.y
  const childBottom = childBounds.y + childBounds.height

  const groupLeft = groupContentBounds.x
  const groupRight = groupContentBounds.x + groupContentBounds.width
  const groupTop = groupContentBounds.y
  const groupBottom = groupContentBounds.y + groupContentBounds.height

  return {
    // How much the child extends beyond each edge (plus padding)
    left: Math.max(0, groupLeft + padding - childLeft),
    right: Math.max(0, childRight - (groupRight - padding)),
    top: Math.max(0, groupTop + padding - childTop),
    bottom: Math.max(0, childBottom - (groupBottom - padding)),
  }
}

/**
 * Calculate the minimum bounding box needed to contain all children with padding.
 *
 * @param children - Array of child bounds in parent's local coordinates
 * @param padding - Padding around all children
 * @param headerHeight - Height of the group header (children start below this)
 * @returns The minimum bounds required for the group
 */
export function calculateGroupBoundsFromChildren(
  children: Bounds[],
  padding = 40,
  headerHeight = 40
): Bounds {
  if (children.length === 0) {
    // Empty group: return minimum size
    return { x: 0, y: 0, width: 200, height: 150 }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const child of children) {
    minX = Math.min(minX, child.x)
    minY = Math.min(minY, child.y)
    maxX = Math.max(maxX, child.x + child.width)
    maxY = Math.max(maxY, child.y + child.height)
  }

  // The group needs to contain all children with padding
  // Children are positioned relative to (0, headerHeight) conceptually
  // So minX/minY might be negative if children are outside the normal content area

  const contentWidth = maxX - minX + 2 * padding
  const contentHeight = maxY - minY + 2 * padding

  // If minX or minY is less than the expected padding, children need shifting
  // We return the bounds that would be needed at origin (0, 0)
  // The caller is responsible for handling position shifts

  return {
    x: 0,
    y: 0,
    width: Math.max(200, contentWidth),
    height: Math.max(150, contentHeight + headerHeight),
  }
}

/**
 * Calculate shift needed to bring all children into positive coordinate space.
 *
 * @param children - Array of child bounds
 * @param padding - Minimum distance from group edge
 * @param headerHeight - Height of group header
 * @returns The (x, y) shift to apply to all children, and the resulting group position delta
 */
export function calculateNormalizationShift(
  children: Bounds[],
  padding = 40,
  headerHeight = 40
): { childShift: { x: number; y: number }; groupPositionDelta: { x: number; y: number } } {
  if (children.length === 0) {
    return { childShift: { x: 0, y: 0 }, groupPositionDelta: { x: 0, y: 0 } }
  }

  let minX = Infinity
  let minY = Infinity

  for (const child of children) {
    minX = Math.min(minX, child.x)
    minY = Math.min(minY, child.y)
  }

  // Children should be at least at padding distance from edges
  // For Y, they should also be below the header
  const expectedMinX = padding
  const expectedMinY = padding + headerHeight

  // If children are to the left/above where they should be, we need to shift them right/down
  // And shift the group position left/up to compensate
  const shiftX = minX < expectedMinX ? expectedMinX - minX : 0
  const shiftY = minY < expectedMinY ? expectedMinY - minY : 0

  return {
    // Shift children in the positive direction
    childShift: { x: shiftX, y: shiftY },
    // Shift group position in the negative direction (to expand left/up)
    groupPositionDelta: { x: -shiftX, y: -shiftY },
  }
}

/**
 * Calculate the centroid (center of mass) of child nodes.
 * Weighted by node area - larger nodes have more influence.
 *
 * @param children - Array of child bounds in parent's local coordinates
 * @returns The centroid point { x, y } or null if no children
 */
export function calculateChildCentroid(children: Bounds[]): { x: number; y: number } | null {
  if (children.length === 0) {
    return null
  }

  let totalX = 0
  let totalY = 0
  let totalArea = 0

  for (const child of children) {
    const area = child.width * child.height
    // Center of this child
    const cx = child.x + child.width / 2
    const cy = child.y + child.height / 2

    totalX += cx * area
    totalY += cy * area
    totalArea += area
  }

  // Avoid division by zero (shouldn't happen with valid children)
  if (totalArea <= 0) {
    // Fall back to simple average if all nodes have zero area
    const avgX = children.reduce((sum, c) => sum + c.x + c.width / 2, 0) / children.length
    const avgY = children.reduce((sum, c) => sum + c.y + c.height / 2, 0) / children.length
    return { x: avgX, y: avgY }
  }

  return {
    x: totalX / totalArea,
    y: totalY / totalArea,
  }
}
