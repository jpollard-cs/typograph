import { describe, expect, it } from 'vitest'

import {
  buildDataChartTableMatrix,
  buildTimestampedChartCsvFilename,
  formatDataChartTableCsv,
  formatDataChartTableMarkdown,
} from '../dataChartTableExport'

const model = {
  version: '1.0' as const,
  type: 'line' as const,
  title: 'Deployments',
  description: 'Successful deployments by week.',
  axes: { x: { label: 'Week' }, y: { label: 'Deployments' } },
  labels: ['Week 1', 'Week 2'],
  series: [
    { id: 'production', label: 'Production', values: [12, 18] },
    { id: 'staging', label: 'Staging', values: [20, 24] },
  ],
}

describe('dataChartTableExport', () => {
  it('builds a matrix aligned with the in-chart data table', () => {
    expect(buildDataChartTableMatrix(model)).toEqual({
      headers: ['Week', 'Production', 'Staging'],
      rows: [
        ['Week 1', '12', '20'],
        ['Week 2', '18', '24'],
      ],
    })
  })

  it('formats the matrix as a GitHub-flavored markdown table', () => {
    const matrix = buildDataChartTableMatrix(model)
    expect(formatDataChartTableMarkdown(matrix)).toBe(
      [
        '| Week | Production | Staging |',
        '| --- | --- | --- |',
        '| Week 1 | 12 | 20 |',
        '| Week 2 | 18 | 24 |',
      ].join('\n')
    )
  })

  it('escapes pipe characters in markdown cells', () => {
    const matrix = {
      headers: ['Label'],
      rows: [['A | B']],
    }
    expect(formatDataChartTableMarkdown(matrix)).toBe(
      ['| Label |', '| --- |', '| A \\| B |'].join('\n')
    )
  })

  it('formats the matrix as CSV with quoting for special characters', () => {
    const matrix = {
      headers: ['Week', 'Notes'],
      rows: [
        ['Week 1', 'ok'],
        ['Week, 2', 'He said "hi"'],
      ],
    }
    expect(formatDataChartTableCsv(matrix)).toBe(
      ['Week,Notes', 'Week 1,ok', '"Week, 2","He said ""hi"""', ''].join('\n')
    )
  })

  it('builds timestamped CSV filenames', () => {
    const at = new Date(2026, 6, 28, 13, 5, 9)
    expect(buildTimestampedChartCsvFilename(at)).toBe('chart-data-20260728-130509.csv')
  })
})
