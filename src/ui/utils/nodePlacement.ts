export type PlacementDirection = 'right' | 'left' | 'up' | 'down'

export interface PlacementRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PlacementSize {
  width: number
  height: number
}

interface ConnectedPlacementOptions {
  sourceRect: PlacementRect
  direction?: PlacementDirection
  nodeSize?: PlacementSize
  gap?: number
  laneStep?: number
  forwardStep?: number
  maxForwardSteps?: number
  isOccupied: (candidateRect: PlacementRect) => boolean
}

interface PointPlacementOptions {
  anchor: { x: number; y: number }
  nodeSize?: PlacementSize
  step?: number
  maxRadiusSteps?: number
  isOccupied: (candidateRect: PlacementRect) => boolean
}

export const DEFAULT_NODE_SIZE: PlacementSize = { width: 260, height: 120 }

const DEFAULT_GAP = 40
const DEFAULT_LANE_STEP = 64
const DEFAULT_FORWARD_STEP = 80
const DEFAULT_MAX_FORWARD_STEPS = 8
const DEFAULT_POINT_STEP = 48
const DEFAULT_MAX_POINT_RADIUS = 6

function rectFromPosition(position: { x: number; y: number }, size: PlacementSize): PlacementRect {
  return {
    x: position.x,
    y: position.y,
    width: size.width,
    height: size.height,
  }
}

function laneOffsets(maxLane: number): number[] {
  const offsets = [0]
  for (let n = 1; n <= maxLane; n++) {
    offsets.push(n, -n)
  }
  return offsets
}

function getDirectionalStart(
  sourceRect: PlacementRect,
  direction: PlacementDirection,
  nodeSize: PlacementSize,
  gap: number
): { x: number; y: number } {
  const sourceCenterX = sourceRect.x + sourceRect.width / 2
  const sourceCenterY = sourceRect.y + sourceRect.height / 2

  switch (direction) {
    case 'left':
      return {
        x: sourceRect.x - nodeSize.width - gap,
        y: sourceCenterY - nodeSize.height / 2,
      }
    case 'up':
      return {
        x: sourceCenterX - nodeSize.width / 2,
        y: sourceRect.y - nodeSize.height - gap,
      }
    case 'down':
      return {
        x: sourceCenterX - nodeSize.width / 2,
        y: sourceRect.y + sourceRect.height + gap,
      }
    case 'right':
    default:
      return {
        x: sourceRect.x + sourceRect.width + gap,
        y: sourceCenterY - nodeSize.height / 2,
      }
  }
}

/**
 * Returns a nearby free position for a newly connected node.
 * Tries to preserve directional intent (right/left/up/down) while avoiding overlap.
 */
export function findConnectedNodePosition({
  sourceRect,
  direction = 'right',
  nodeSize = DEFAULT_NODE_SIZE,
  gap = DEFAULT_GAP,
  laneStep = DEFAULT_LANE_STEP,
  forwardStep = DEFAULT_FORWARD_STEP,
  maxForwardSteps = DEFAULT_MAX_FORWARD_STEPS,
  isOccupied,
}: ConnectedPlacementOptions): { x: number; y: number } {
  const start = getDirectionalStart(sourceRect, direction, nodeSize, gap)

  for (let forward = 0; forward <= maxForwardSteps; forward++) {
    const laneLimit = Math.min(maxForwardSteps, Math.max(2, forward + 1))
    for (const lane of laneOffsets(laneLimit)) {
      let candidate = { ...start }
      const axisOffset = forward * forwardStep
      const crossOffset = lane * laneStep

      if (direction === 'right') {
        candidate = { x: start.x + axisOffset, y: start.y + crossOffset }
      } else if (direction === 'left') {
        candidate = { x: start.x - axisOffset, y: start.y + crossOffset }
      } else if (direction === 'down') {
        candidate = { x: start.x + crossOffset, y: start.y + axisOffset }
      } else if (direction === 'up') {
        candidate = { x: start.x + crossOffset, y: start.y - axisOffset }
      }

      const candidateRect = rectFromPosition(candidate, nodeSize)
      if (!isOccupied(candidateRect)) {
        return candidate
      }
    }
  }

  return start
}

/**
 * Returns a nearby free position around an anchor point (usually viewport center).
 */
export function findOpenPositionNearPoint({
  anchor,
  nodeSize = DEFAULT_NODE_SIZE,
  step = DEFAULT_POINT_STEP,
  maxRadiusSteps = DEFAULT_MAX_POINT_RADIUS,
  isOccupied,
}: PointPlacementOptions): { x: number; y: number } {
  const desired = { x: anchor.x - nodeSize.width / 2, y: anchor.y - nodeSize.height / 2 }

  if (!isOccupied(rectFromPosition(desired, nodeSize))) {
    return desired
  }

  for (let radius = 1; radius <= maxRadiusSteps; radius++) {
    const candidates: Array<{ x: number; y: number }> = []
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue
        candidates.push({ x: desired.x + dx * step, y: desired.y + dy * step })
      }
    }

    candidates.sort((a, b) => {
      const ax = Math.abs(a.x - desired.x)
      const ay = Math.abs(a.y - desired.y)
      const bx = Math.abs(b.x - desired.x)
      const by = Math.abs(b.y - desired.y)
      return ax + ay - (bx + by)
    })

    for (const candidate of candidates) {
      if (!isOccupied(rectFromPosition(candidate, nodeSize))) {
        return candidate
      }
    }
  }

  return desired
}
