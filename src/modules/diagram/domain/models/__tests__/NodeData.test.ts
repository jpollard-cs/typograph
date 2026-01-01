import { NodeData } from '../NodeData'

describe('NodeData Value Object', () => {
  it('should create empty data', () => {
    const data = NodeData.empty()
    expect(data.description).toBeUndefined()
    expect(data.tags).toHaveLength(0)
  })

  it('should create with props', () => {
    const raw = {
      description: 'desc',
      notes: 'notes',
      tags: ['a', 'b'],
      customField: 123,
    }
    const data = NodeData.create(raw).getValue() // Note: create takes specific props, not raw bag
    // Wait, check signature: create(props: { description?: string; notes?: string; tags?: string[]; customData?: Record<string, any>; })

    const props = {
      description: 'desc',
      notes: 'notes',
      tags: ['a', 'b'],
      customData: { customField: 123 },
    }
    const result = NodeData.create(props)
    expect(result.isSuccess()).toBe(true)

    const d = result.getValue()
    expect(d.description).toBe('desc')
    expect(d.tags).toContain('a')
    expect(d.customData.customField).toBe(123)
  })

  it('should map from raw DTO correctly', () => {
    const raw = {
      description: 'desc',
      tags: ['t1'],
      bgColor: '#fff',
      customField: 'custom',
    }
    const data = NodeData.fromRaw(raw)
    expect(data.description).toBe('desc')
    expect(data.tags).toContain('t1')
    expect(data.bgColor).toBe('#fff')
    expect(data.customData.customField).toBe('custom')
  })

  it('should map back to DTO correctly', () => {
    const props = {
      description: 'desc',
      customData: { color: 'red' },
    }
    const data = NodeData.create(props).getValue()
    const dto = data.toDTO()

    expect(dto.description).toBe('desc')
    expect(dto.color).toBe('red') // Flattened
  })

  it('should sanitize non-serializable custom data when using fromRaw', () => {
    const raw = {
      description: 'desc',
      customFunc: () => 'test', // Non-serializable function
      customSymbol: Symbol('test'), // Non-serializable symbol
      customData: { value: 42 }, // Serializable
    }
    const data = NodeData.fromRaw(raw)
    expect(data.description).toBe('desc')
    expect(data.customData).toBeDefined()
    expect(data.customData.customFunc).toBeUndefined() // Function stripped
    expect(data.customData.customSymbol).toBeUndefined() // Symbol stripped
    expect(data.customData.customData).toEqual({ value: 42 }) // Valid data preserved
  })

  it('should handle circular references gracefully when using fromRaw', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const raw: any = { description: 'desc' }
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    raw.self = raw // Create circular reference

    const data = NodeData.fromRaw(raw)
    expect(data.description).toBe('desc')
    expect(data.customData).toEqual({}) // Circular refs result in empty custom data
  })
})
