import type { DataChart } from '../../../../modules/dataChart/domain/dataChart'

export interface DataChartTableMatrix {
  readonly headers: readonly string[]
  readonly rows: readonly (readonly string[])[]
}

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 })

function formatCellValue(value: number): string {
  return numberFormatter.format(value)
}

/**
 * Build the tabular matrix backing the in-chart data table and clipboard/CSV exports.
 */
export function buildDataChartTableMatrix(model: DataChart): DataChartTableMatrix {
  const headers = [model.axes.x.label, ...model.series.map((series) => series.label)]
  const rows = model.labels.map((label, dataIndex) => [
    label,
    ...model.series.map((series) => formatCellValue(series.values[dataIndex] ?? NaN)),
  ])
  return { headers, rows }
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|')
}

export function formatDataChartTableMarkdown(matrix: DataChartTableMatrix): string {
  const headerRow = `| ${matrix.headers.map(escapeMarkdownCell).join(' | ')} |`
  const separator = `| ${matrix.headers.map(() => '---').join(' | ')} |`
  const bodyRows = matrix.rows.map((row) => `| ${row.map(escapeMarkdownCell).join(' | ')} |`)
  return [headerRow, separator, ...bodyRows].join('\n')
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function formatDataChartTableCsv(matrix: DataChartTableMatrix): string {
  const lines = [matrix.headers, ...matrix.rows].map((row) =>
    row.map((cell) => escapeCsvCell(cell)).join(',')
  )
  return `${lines.join('\n')}\n`
}

export function buildTimestampedChartCsvFilename(at = new Date()): string {
  const stamp = [
    at.getFullYear(),
    String(at.getMonth() + 1).padStart(2, '0'),
    String(at.getDate()).padStart(2, '0'),
    '-',
    String(at.getHours()).padStart(2, '0'),
    String(at.getMinutes()).padStart(2, '0'),
    String(at.getSeconds()).padStart(2, '0'),
  ].join('')
  return `chart-data-${stamp}.csv`
}
