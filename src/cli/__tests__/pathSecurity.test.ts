import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { isContainedPath } from '../pathSecurity'

describe('isContainedPath', () => {
  it('rejects Windows candidates on a different drive', () => {
    expect(
      isContainedPath('C:\\typograph\\runtime', 'D:\\viewer-template.html', {
        pathSemantics: path.win32,
      })
    ).toBe(false)
  })

  it('accepts children but rejects parents with either path semantics', () => {
    expect(
      isContainedPath('C:\\typograph\\runtime', 'C:\\typograph\\runtime\\assets\\viewer.js', {
        pathSemantics: path.win32,
      })
    ).toBe(true)
    expect(
      isContainedPath('C:\\typograph\\runtime', 'C:\\typograph\\outside.js', {
        pathSemantics: path.win32,
      })
    ).toBe(false)
    expect(isContainedPath('/opt/typograph/runtime', '/opt/typograph/runtime/viewer.js')).toBe(true)
    expect(isContainedPath('/opt/typograph/runtime', '/opt/typograph/outside.js')).toBe(false)
  })

  it('only accepts the root when explicitly allowed', () => {
    expect(isContainedPath('/opt/typograph/runtime', '/opt/typograph/runtime')).toBe(false)
    expect(
      isContainedPath('/opt/typograph/runtime', '/opt/typograph/runtime', { allowRoot: true })
    ).toBe(true)
  })
})
