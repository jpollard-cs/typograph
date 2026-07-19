import { describe, expect, it } from 'vitest'

import { parseDataChart } from '../parseDataChart'

function validChart() {
  return {
    version: '1.0',
    type: 'bar',
    title: 'Deployments',
    description: 'Successful deployments by environment.',
    axes: {
      x: { label: 'Week' },
      y: { label: 'Deployments' },
    },
    labels: ['Week 1', 'Week 2'],
    series: [
      { id: 'production', label: 'Production', values: [12, 18] },
      { id: 'staging', label: 'Staging', values: [20, 24] },
    ],
  }
}

describe('parseDataChart', () => {
  it('returns a strongly typed chart for valid versioned JSON', () => {
    const result = parseDataChart({ source: JSON.stringify(validChart()) })

    expect(result).toMatchObject({
      ok: true,
      value: {
        version: '1.0',
        type: 'bar',
        series: [{ id: 'production' }, { id: 'staging' }],
      },
    })
  })

  it('reports malformed JSON as an actionable result', () => {
    const result = parseDataChart({ source: '{"version":"1.0",}' })

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'invalid-json',
        hint: expect.stringContaining('commas'),
      },
    })
  })

  it('rejects unknown fields at the schema boundary', () => {
    const result = parseDataChart({
      source: JSON.stringify({ ...validChart(), remoteDataUrl: 'https://example.test/data.json' }),
    })

    expect(result).toMatchObject({
      ok: false,
      error: { code: 'invalid-schema', message: expect.stringContaining('Unrecognized key') },
    })
  })

  it('requires stable unique series IDs', () => {
    const chart = validChart()
    chart.series[1].id = 'production'

    const result = parseDataChart({ source: JSON.stringify(chart) })

    expect(result).toMatchObject({
      ok: false,
      error: { code: 'duplicate-series-id', seriesId: 'production' },
    })
  })

  it('requires one value per label in every series', () => {
    const chart = validChart()
    chart.series[0].values = [12]

    const result = parseDataChart({ source: JSON.stringify(chart) })

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'series-length-mismatch',
        seriesId: 'production',
        actual: 1,
        expected: 2,
      },
    })
  })

  it('returns an explicit limit failure for overly dense bar charts', () => {
    const labels = Array.from({ length: 31 }, (_, index) => `Label ${index + 1}`)
    const chart = {
      ...validChart(),
      labels,
      series: Array.from({ length: 8 }, (_, seriesIndex) => ({
        id: `series-${seriesIndex}`,
        label: `Series ${seriesIndex + 1}`,
        values: labels.map((_, valueIndex) => seriesIndex + valueIndex),
      })),
    }

    const result = parseDataChart({ source: JSON.stringify(chart) })

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: 'dataset-limit-exceeded',
        chartType: 'bar',
        actual: 248,
        maximum: 240,
      },
    })
  })

  it('stops oversized source text before parsing JSON', () => {
    const result = parseDataChart({ source: ' '.repeat(65_537) })

    expect(result).toMatchObject({
      ok: false,
      error: { code: 'source-too-large', actual: 65_537, maximum: 65_536 },
    })
  })
})
