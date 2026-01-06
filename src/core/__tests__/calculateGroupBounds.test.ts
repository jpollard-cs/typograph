import { describe, it, expect } from 'vitest'

import { calculateGroupBounds, calculateGroupBoundsAbsolute } from '../calculateGroupBounds'

describe('calculateGroupBounds', () => {
  describe('empty groups', () => {
    it('should return minimum dimensions for empty array', () => {
      const result = calculateGroupBounds([])
      expect(result.width).toBe(200)
      expect(result.height).toBe(150)
    })

    it('should respect custom minimum dimensions', () => {
      const result = calculateGroupBounds([], 20, 300, 250)
      expect(result.width).toBe(300)
      expect(result.height).toBe(250)
    })
  })

  describe('single child', () => {
    it('should calculate bounds for single node at origin', () => {
      const children = [{ position: { x: 0, y: 0 }, width: 100, height: 60 }]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(200) // 100 + 2*20 = 140, but min is 200
      expect(result.height).toBe(150) // 60 + 2*20, but min is 150
      expect(result.minX).toBe(0)
      expect(result.minY).toBe(0)
      expect(result.maxX).toBe(100)
      expect(result.maxY).toBe(60)
    })

    it('should handle node with offset position', () => {
      const children = [{ position: { x: 50, y: 30 }, width: 100, height: 60 }]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(200) // min width
      expect(result.height).toBe(150) // min height
      expect(result.minX).toBe(50)
      expect(result.minY).toBe(30)
      expect(result.maxX).toBe(150)
      expect(result.maxY).toBe(90)
    })

    it('should use default dimensions when not provided', () => {
      const children = [{ position: { x: 0, y: 0 } }]
      const result = calculateGroupBounds(children, 20)

      // Default: 100x60, plus 2*20 padding
      expect(result.width).toBe(200) // min width applies
      expect(result.height).toBe(150) // min height applies
    })
  })

  describe('multiple children', () => {
    it('should calculate bounds for horizontally aligned nodes', () => {
      const children = [
        { position: { x: 10, y: 10 }, width: 100, height: 60 },
        { position: { x: 150, y: 10 }, width: 100, height: 60 },
      ]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(280) // 10 to 250, plus 2*20
      expect(result.height).toBe(150) // min height
      expect(result.minX).toBe(10)
      expect(result.minY).toBe(10)
      expect(result.maxX).toBe(250)
      expect(result.maxY).toBe(70)
    })

    it('should calculate bounds for vertically aligned nodes', () => {
      const children = [
        { position: { x: 10, y: 10 }, width: 100, height: 60 },
        { position: { x: 10, y: 100 }, width: 100, height: 60 },
      ]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(200) // min width
      expect(result.height).toBe(190) // 10 to 160, plus 2*20
      expect(result.minX).toBe(10)
      expect(result.minY).toBe(10)
      expect(result.maxX).toBe(110)
      expect(result.maxY).toBe(160)
    })

    it('should calculate bounds for scattered nodes', () => {
      const children = [
        { position: { x: 0, y: 0 }, width: 100, height: 60 },
        { position: { x: 200, y: 150 }, width: 100, height: 60 },
        { position: { x: 100, y: 75 }, width: 100, height: 60 },
      ]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(340) // 0 to 300, plus 2*20
      expect(result.height).toBe(250) // 0 to 210, plus 2*20
      expect(result.minX).toBe(0)
      expect(result.minY).toBe(0)
      expect(result.maxX).toBe(300)
      expect(result.maxY).toBe(210)
    })
  })

  describe('negative positions', () => {
    it('should handle children positioned at negative coordinates', () => {
      const children = [
        { position: { x: -50, y: -30 }, width: 100, height: 60 },
        { position: { x: 100, y: 80 }, width: 100, height: 60 },
      ]
      const result = calculateGroupBounds(children, 20)

      expect(result.width).toBe(290) // -50 to 200, plus 2*20
      expect(result.height).toBe(210) // -30 to 140, plus 2*20
      expect(result.minX).toBe(-50)
      expect(result.minY).toBe(-30)
      expect(result.maxX).toBe(200)
      expect(result.maxY).toBe(140)
    })
  })

  describe('custom padding', () => {
    it('should respect custom padding values', () => {
      const children = [{ position: { x: 0, y: 0 }, width: 100, height: 60 }]
      const result = calculateGroupBounds(children, 50)

      expect(result.width).toBe(200) // 100 + 2*50, but min is 200
      expect(result.height).toBe(160) // 60 + 2*50
    })

    it('should handle zero padding', () => {
      const children = [{ position: { x: 0, y: 0 }, width: 100, height: 60 }]
      const result = calculateGroupBounds(children, 0)

      expect(result.width).toBe(200) // min width
      expect(result.height).toBe(150) // min height
    })
  })

  describe('minimum dimensions enforcement', () => {
    it('should enforce minimum width even with small children', () => {
      const children = [{ position: { x: 10, y: 10 }, width: 50, height: 30 }]
      const result = calculateGroupBounds(children, 10, 200, 150)

      expect(result.width).toBe(200) // enforced min
      expect(result.height).toBe(150) // enforced min
    })

    it('should not enforce minimum when children exceed it', () => {
      const children = [{ position: { x: 0, y: 0 }, width: 300, height: 200 }]
      const result = calculateGroupBounds(children, 20, 200, 150)

      expect(result.width).toBe(340) // 300 + 2*20
      expect(result.height).toBe(240) // 200 + 2*20
    })
  })
})

describe('calculateGroupBoundsAbsolute', () => {
  it('should convert absolute positions to relative', () => {
    const groupPosition = { x: 100, y: 50 }
    const children = [
      { position: { x: 110, y: 60 }, width: 100, height: 60 }, // relative: 10, 10
      { position: { x: 250, y: 130 }, width: 100, height: 60 }, // relative: 150, 80
    ]
    const result = calculateGroupBoundsAbsolute(children, groupPosition, 20)

    expect(result.width).toBe(280) // 10 to 250, plus 2*20
    expect(result.height).toBe(170) // 10 to 140, plus 2*20
    expect(result.minX).toBe(10)
    expect(result.minY).toBe(10)
  })

  it('should handle children at same position as group', () => {
    const groupPosition = { x: 100, y: 100 }
    const children = [{ position: { x: 100, y: 100 }, width: 100, height: 60 }]
    const result = calculateGroupBoundsAbsolute(children, groupPosition, 20)

    expect(result.minX).toBe(0)
    expect(result.minY).toBe(0)
    expect(result.maxX).toBe(100)
    expect(result.maxY).toBe(60)
  })

  it('should handle children before group origin', () => {
    const groupPosition = { x: 100, y: 100 }
    const children = [{ position: { x: 50, y: 70 }, width: 100, height: 60 }]
    const result = calculateGroupBoundsAbsolute(children, groupPosition, 20)

    expect(result.minX).toBe(-50)
    expect(result.minY).toBe(-30)
  })
})
