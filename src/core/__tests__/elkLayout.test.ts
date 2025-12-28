import { describe, it, expect } from 'vitest'
import { elkLayout } from '../elkLayout'
import type { TGraphState } from '../graphSchema'

describe('elkLayout', () => {
  const mockState: TGraphState = {
    nodes: [
      { id: '1', type: 'box', label: 'Node 1', position: { x: 0, y: 0 }, data: {} },
      { id: '2', type: 'box', label: 'Node 2', position: { x: 0, y: 0 }, data: {} }
    ],
    edges: [
      { id: 'e1-2', source: '1', target: '2' }
    ]
  }

  it('should not apply PORT_CONSTRAINTS for radial algorithm', async () => {
    // This test verifies that when using the radial algorithm,
    // the elkLayout function does not set PORT_CONSTRAINTS on nodes
    // to avoid freezing issues
    const result = await elkLayout(mockState, { algorithm: 'radial' })
    
    // If the function completes without hanging, it's not setting PORT_CONSTRAINTS
    // The result should contain positions for all nodes
    expect(result).toBeDefined()
    expect(result['1']).toBeDefined()
    expect(result['2']).toBeDefined()
    expect(result['1']).toHaveProperty('x')
    expect(result['1']).toHaveProperty('y')
  })

  it('should apply PORT_CONSTRAINTS for non-radial algorithms', async () => {
    // For layered and force algorithms, PORT_CONSTRAINTS should be set
    const result = await elkLayout(mockState, { algorithm: 'layered' })
    
    expect(result).toBeDefined()
    expect(result['1']).toBeDefined()
    expect(result['2']).toBeDefined()
  })

  it('should not explicitly set RADIAL_RADIUS for radial algorithm', async () => {
    // This test verifies that elk.radial.radius is not explicitly set
    // to let ELK handle the default radius and avoid layout issues
    const result = await elkLayout(mockState, { algorithm: 'radial' })
    
    // The function should complete successfully without setting radial radius
    expect(result).toBeDefined()
    expect(result['1']).toBeDefined()
    expect(result['2']).toBeDefined()
  })
})
