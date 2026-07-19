import { validateJsonComplexity } from '../jsonComplexity'

describe('validateJsonComplexity', () => {
  it('reports a combined value that exceeds its value budget', () => {
    expect(
      validateJsonComplexity({
        maxDepth: 10,
        maxValues: 3,
        value: { first: 1, second: 2, third: 3 },
      })
    ).toMatchObject([{ path: '/third' }])
  })

  it('reports every over-depth branch with deterministic paths', () => {
    expect(
      validateJsonComplexity({
        maxDepth: 1,
        maxValues: 100,
        value: { first: { nested: true }, second: { nested: true } },
      })
    ).toMatchObject([{ path: '/first/nested' }, { path: '/second/nested' }])
  })
})
