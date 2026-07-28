import { describe, expect, it } from 'vitest'

import { areFlowNodesSyncedWithDocument, hasRemoteShareDocumentUrl } from '../shareBoot'

describe('hasRemoteShareDocumentUrl', () => {
  it('detects an allowlisted share url query param', () => {
    expect(
      hasRemoteShareDocumentUrl(
        '?url=https%3A%2F%2Fgist.githubusercontent.com%2Fo%2F1%2Fraw%2Fa%2Fdoc.json'
      )
    ).toBe(true)
  })

  it('is false without url, and ignores blank url', () => {
    expect(hasRemoteShareDocumentUrl('?node=mermaid&block=mermaid:0')).toBe(false)
    expect(hasRemoteShareDocumentUrl('?url=')).toBe(false)
    expect(hasRemoteShareDocumentUrl('?url=%20')).toBe(false)
    expect(hasRemoteShareDocumentUrl(null)).toBe(false)
  })

  it('accepts URLSearchParams', () => {
    const params = new URLSearchParams()
    params.set('url', 'https://raw.githubusercontent.com/o/r/main/a.json')
    expect(hasRemoteShareDocumentUrl(params)).toBe(true)
  })
})

describe('areFlowNodesSyncedWithDocument', () => {
  it('requires the focused node in both domain and flow sets', () => {
    expect(
      areFlowNodesSyncedWithDocument({
        documentNodeIds: ['a', 'mermaid', 'c'],
        flowNodeIds: ['a', 'c'],
        requiredNodeId: 'mermaid',
      })
    ).toBe(false)

    expect(
      areFlowNodesSyncedWithDocument({
        documentNodeIds: ['a', 'mermaid', 'c'],
        flowNodeIds: ['a', 'mermaid', 'c'],
        requiredNodeId: 'mermaid',
      })
    ).toBe(true)
  })

  it('treats empty documents as synced only when flow is empty', () => {
    expect(
      areFlowNodesSyncedWithDocument({
        documentNodeIds: [],
        flowNodeIds: [],
      })
    ).toBe(true)
    expect(
      areFlowNodesSyncedWithDocument({
        documentNodeIds: [],
        flowNodeIds: ['stale'],
      })
    ).toBe(false)
  })

  it('rejects stale flow nodes left over from a prior local document', () => {
    expect(
      areFlowNodesSyncedWithDocument({
        documentNodeIds: ['mermaid', 'trend-chart'],
        flowNodeIds: ['local-1', 'local-2', 'local-3'],
        requiredNodeId: 'mermaid',
      })
    ).toBe(false)
  })
})
