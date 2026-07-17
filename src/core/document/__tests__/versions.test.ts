import { compareSemVer } from '../versions'

describe('compareSemVer', () => {
  it.each([
    ['1.0.1', '1.0.0', 1],
    ['2.0.0', '1.99.99', 1],
    ['1.0.0-alpha', '1.0.0', -1],
    ['1.0.0-alpha.2', '1.0.0-alpha.10', -1],
    ['1.0.0-alpha', '1.0.0-alpha.1', -1],
    ['1.0.0+one', '1.0.0+two', 0],
  ])('compares %s with %s', (left, right, expectedSign) => {
    expect(Math.sign(compareSemVer(left, right))).toBe(expectedSign)
  })
})
