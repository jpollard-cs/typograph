export const DATA_CHART_SCHEMA_VERSION = '1.0' as const

export const DATA_CHART_LIMITS = {
  sourceCharacters: 65_536,
  labels: 96,
  series: 8,
  barPoints: 240,
  linePoints: 768,
} as const

export type DataChartType = 'bar' | 'line'

export interface DataChartAxis {
  readonly label: string
}

export interface DataChartSeries {
  readonly id: string
  readonly label: string
  readonly values: readonly number[]
}

export interface DataChart {
  readonly version: typeof DATA_CHART_SCHEMA_VERSION
  readonly type: DataChartType
  readonly title: string
  readonly description: string
  readonly axes: {
    readonly x: DataChartAxis
    readonly y: DataChartAxis
  }
  readonly labels: readonly string[]
  readonly series: readonly DataChartSeries[]
}

export type DataChartParseFailure =
  | {
      readonly code: 'source-too-large'
      readonly actual: number
      readonly maximum: number
      readonly message: string
      readonly hint: string
    }
  | {
      readonly code: 'invalid-json'
      readonly line?: number
      readonly column?: number
      readonly message: string
      readonly hint: string
    }
  | {
      readonly code: 'invalid-schema'
      readonly path?: string
      readonly message: string
      readonly hint: string
    }
  | {
      readonly code: 'duplicate-series-id'
      readonly seriesId: string
      readonly message: string
      readonly hint: string
    }
  | {
      readonly code: 'series-length-mismatch'
      readonly seriesId: string
      readonly actual: number
      readonly expected: number
      readonly message: string
      readonly hint: string
    }
  | {
      readonly code: 'dataset-limit-exceeded'
      readonly chartType: DataChartType
      readonly actual: number
      readonly maximum: number
      readonly message: string
      readonly hint: string
    }
