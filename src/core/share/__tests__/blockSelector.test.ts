import { describe, expect, it } from 'vitest'

import {
  blockSelectorForStartLine,
  extractFenceSource,
  formatBlockSelector,
  parseBlockSelector,
  resolveBlockInMarkdown,
} from '../blockSelector'

const sampleMarkdown = [
  '# Intro',
  '',
  '```mermaid',
  'flowchart LR',
  '  A --> B',
  '```',
  '',
  'Some text',
  '',
  '```typograph-chart',
  '{"version":"1.0","type":"bar","labels":["a"],"series":[{"id":"s","label":"S","values":[1]}]}',
  '```',
  '',
  '```mermaid',
  'sequenceDiagram',
  '  Alice->>Bob: hi',
  '```',
  '',
  '```json',
  '{"ignored":true}',
  '```',
].join('\n')

describe('parseBlockSelector', () => {
  it('parses lang:index selectors', () => {
    expect(parseBlockSelector('mermaid:0')).toEqual({
      kind: 'lang-index',
      language: 'mermaid',
      index: 0,
    })
    expect(parseBlockSelector('typograph-chart:2')).toEqual({
      kind: 'lang-index',
      language: 'typograph-chart',
      index: 2,
    })
  })

  it('parses Lstart line fallbacks', () => {
    expect(parseBlockSelector('L12')).toEqual({ kind: 'line', startLine: 12 })
    expect(parseBlockSelector('l3')).toEqual({ kind: 'line', startLine: 3 })
  })

  it('rejects unsupported selectors', () => {
    expect(parseBlockSelector('python:0')).toBeNull()
    expect(parseBlockSelector('mermaid:-1')).toBeNull()
    expect(parseBlockSelector('L0')).toBeNull()
    expect(parseBlockSelector('')).toBeNull()
    expect(parseBlockSelector(null)).toBeNull()
  })
})

describe('resolveBlockInMarkdown', () => {
  it('resolves 0-based lang indexes across mixed fences', () => {
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('mermaid:0')!)).toEqual({
      language: 'mermaid',
      index: 0,
      startLine: 3,
      endLine: 6,
    })
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('mermaid:1')!)).toEqual({
      language: 'mermaid',
      index: 1,
      startLine: 14,
      endLine: 17,
    })
    expect(
      resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('typograph-chart:0')!)
    ).toEqual({
      language: 'typograph-chart',
      index: 0,
      startLine: 10,
      endLine: 12,
    })
  })

  it('resolves Lstart against fence open or containing lines', () => {
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('L3')!)).toMatchObject({
      language: 'mermaid',
      index: 0,
      startLine: 3,
    })
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('L15')!)).toMatchObject({
      language: 'mermaid',
      index: 1,
      startLine: 14,
    })
  })

  it('soft-fails missing indexes and ignores non-builtin languages', () => {
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('mermaid:9')!)).toBeNull()
    expect(
      resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('typograph-chart:1')!)
    ).toBeNull()
    expect(resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('L19')!)).toBeNull()
    expect(resolveBlockInMarkdown('', parseBlockSelector('mermaid:0')!)).toBeNull()
  })

  it('formats lang selectors for share links', () => {
    expect(formatBlockSelector({ language: 'mermaid', index: 0 })).toBe('mermaid:0')
    expect(formatBlockSelector({ language: 'typograph-chart', index: 2 })).toBe('typograph-chart:2')
  })

  it('builds lang:n selectors from fence start lines', () => {
    expect(blockSelectorForStartLine(sampleMarkdown, 3)).toBe('mermaid:0')
    expect(blockSelectorForStartLine(sampleMarkdown, 10)).toBe('typograph-chart:0')
    expect(blockSelectorForStartLine(sampleMarkdown, 14)).toBe('mermaid:1')
    expect(blockSelectorForStartLine(sampleMarkdown, 19)).toBeNull()
    expect(blockSelectorForStartLine(sampleMarkdown, null)).toBeNull()
  })

  it('extracts fence body source for resolved share focus blocks', () => {
    const mermaid = resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('mermaid:0')!)!
    expect(extractFenceSource(sampleMarkdown, mermaid)).toBe('flowchart LR\n  A --> B')

    const chart = resolveBlockInMarkdown(sampleMarkdown, parseBlockSelector('typograph-chart:0')!)!
    expect(extractFenceSource(sampleMarkdown, chart)).toContain('"type":"bar"')
  })
})
