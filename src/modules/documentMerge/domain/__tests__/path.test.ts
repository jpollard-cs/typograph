import { compareUtf16, formatDocumentPath } from '../path'

describe('document merge paths', () => {
  it('uses unambiguous RFC 6901 pointers with an empty document root', () => {
    expect(formatDocumentPath([])).toBe('')
    expect(formatDocumentPath(['extensions', '@acme/review', 'a/b~c'])).toBe(
      '/extensions/@acme~1review/a~1b~0c'
    )
  })

  it('orders strings by UTF-16 code units without locale dependence', () => {
    expect(compareUtf16('same', 'same')).toBe(0)
    expect(compareUtf16('\ud83d\ude00', '\ue000')).toBe(-1)
    expect(compareUtf16('z', 'a')).toBe(1)
  })
})
