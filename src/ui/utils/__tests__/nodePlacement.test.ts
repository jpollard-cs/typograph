import { describe, expect, it } from 'vitest'

import {
  findConnectedNodePosition,
  findOpenPositionNearPoint,
  type PlacementRect,
} from '../nodePlacement'

const free = () => false

describe('nodePlacement', () => {
  it('places connected node to the right when space is free', () => {
    const sourceRect: PlacementRect = { x: 100, y: 100, width: 200, height: 100 }

    const position = findConnectedNodePosition({
      sourceRect,
      direction: 'right',
      nodeSize: { width: 120, height: 80 },
      gap: 40,
      isOccupied: free,
    })

    expect(position).toEqual({ x: 340, y: 110 })
  })

  it('moves down a lane when first connected slot is occupied', () => {
    const sourceRect: PlacementRect = { x: 100, y: 100, width: 200, height: 100 }
    const occupied = new Set(['340,110'])

    const position = findConnectedNodePosition({
      sourceRect,
      direction: 'right',
      nodeSize: { width: 120, height: 80 },
      gap: 40,
      laneStep: 60,
      isOccupied: (candidateRect) => occupied.has(`${candidateRect.x},${candidateRect.y}`),
    })

    expect(position).toEqual({ x: 340, y: 170 })
  })

  it('places connected node above when direction is up', () => {
    const sourceRect: PlacementRect = { x: 300, y: 300, width: 200, height: 100 }

    const position = findConnectedNodePosition({
      sourceRect,
      direction: 'up',
      nodeSize: { width: 120, height: 80 },
      gap: 40,
      isOccupied: free,
    })

    expect(position).toEqual({ x: 340, y: 180 })
  })

  it('places point-based nodes at center when free', () => {
    const position = findOpenPositionNearPoint({
      anchor: { x: 500, y: 400 },
      nodeSize: { width: 120, height: 80 },
      isOccupied: free,
    })

    expect(position).toEqual({ x: 440, y: 360 })
  })

  it('searches nearby positions when center slot is occupied', () => {
    const occupied = new Set(['440,360'])

    const position = findOpenPositionNearPoint({
      anchor: { x: 500, y: 400 },
      nodeSize: { width: 120, height: 80 },
      step: 40,
      isOccupied: (candidateRect) => occupied.has(`${candidateRect.x},${candidateRect.y}`),
    })

    expect(position).toEqual({ x: 400, y: 360 })
  })
})
