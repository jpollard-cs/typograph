import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'

import type { DataChart } from '../../../../modules/dataChart/domain/dataChart'
import type { ChartConfiguration, ChartDataset, ChartType, PointStyle } from 'chart.js'

type SupportedChartType = Extract<ChartType, 'bar' | 'line'>
type ChartPoint = { readonly x: number; readonly y: number }
type DataChartInstance = Chart<SupportedChartType, ChartPoint[], string>

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip
)

const FALLBACK_SERIES_COLORS = [
  '#0072b2',
  '#d55e00',
  '#009e73',
  '#7c3aed',
  '#a16207',
  '#be185d',
  '#0369a1',
  '#374151',
] as const

const LINE_DASHES = [[], [8, 4], [3, 3], [10, 3, 2, 3]] as const
const POINT_STYLES: readonly PointStyle[] = [
  'circle',
  'rect',
  'triangle',
  'rectRot',
  'cross',
  'star',
  'line',
  'dash',
]

export interface DataChartHandle {
  readonly setSeriesVisible: (request: {
    readonly seriesIndex: number
    readonly visible: boolean
  }) => void
  readonly focusPoint: (request: {
    readonly seriesIndex: number
    readonly dataIndex: number
  }) => void
  readonly clearFocus: () => void
  readonly refreshTheme: () => void
  readonly exportPngBlob: (request?: { readonly scale?: number }) => Promise<Blob>
  /**
   * Temporarily bump Chart.js devicePixelRatio so canvas bitmaps captured during
   * DOM export are high-resolution, then restore.
   */
  readonly withExportResolution: <T>(scale: number, run: () => Promise<T> | T) => Promise<T>
  readonly destroy: () => void
}

function cssValue(style: CSSStyleDeclaration, property: string, fallback: string): string {
  return style.getPropertyValue(property).trim() || fallback
}

export function readSeriesColors(element: Element): readonly string[] {
  const style = getComputedStyle(element)
  return FALLBACK_SERIES_COLORS.map((fallback, index) =>
    cssValue(style, `--chart-series-${index + 1}`, fallback)
  )
}

function withAlpha(color: string, alpha: number): string {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color)
  if (!match) return color
  const [, red, green, blue] = match
  return `rgba(${Number.parseInt(red, 16)}, ${Number.parseInt(green, 16)}, ${Number.parseInt(blue, 16)}, ${alpha})`
}

function datasetsFor({
  model,
  colors,
}: {
  model: DataChart
  colors: readonly string[]
}): ChartDataset<SupportedChartType, ChartPoint[]>[] {
  return model.series.map((series, seriesIndex) => {
    const color = colors[seriesIndex] ?? FALLBACK_SERIES_COLORS[seriesIndex]
    return {
      label: series.label,
      data: series.values.map((value, dataIndex) => ({ x: dataIndex, y: value })),
      backgroundColor: model.type === 'bar' ? withAlpha(color, 0.72) : withAlpha(color, 0.14),
      borderColor: color,
      borderWidth: 2,
      borderDash: [...LINE_DASHES[seriesIndex % LINE_DASHES.length]],
      pointStyle: POINT_STYLES[seriesIndex % POINT_STYLES.length],
      pointRadius: model.type === 'line' ? 3 : 0,
      pointHoverRadius: model.type === 'line' ? 5 : 0,
      tension: 0,
      parsing: false,
      normalized: true,
    }
  })
}

function configurationFor({
  canvas,
  model,
}: {
  canvas: HTMLCanvasElement
  model: DataChart
}): ChartConfiguration<SupportedChartType, ChartPoint[], string> {
  const style = getComputedStyle(canvas)
  const colors = readSeriesColors(canvas)
  const ink = cssValue(style, '--ink', '#202124')
  const muted = cssValue(style, '--muted', '#667085')
  const border = cssValue(style, '--border', '#e4e4e7')

  return {
    type: model.type,
    data: {
      labels: [...model.labels],
      datasets: datasetsFor({ model, colors }),
    },
    options: {
      animation: false,
      maintainAspectRatio: false,
      normalized: true,
      parsing: false,
      responsive: true,
      resizeDelay: 100,
      interaction: { axis: 'x', intersect: false, mode: 'index' },
      layout: {
        padding: { top: 4, right: 8, bottom: 2, left: 4 },
      },
      plugins: {
        tooltip: { enabled: true },
      },
      scales: {
        x: {
          type: 'category',
          border: { color: border },
          grid: { display: false },
          ticks: {
            autoSkip: true,
            color: muted,
            maxRotation: 0,
            minRotation: 0,
            sampleSize: 24,
            padding: 4,
          },
          title: { color: ink, display: true, text: model.axes.x.label, padding: { top: 6 } },
        },
        y: {
          type: 'linear',
          beginAtZero: model.type === 'bar',
          border: { color: border },
          grid: { color: border },
          ticks: { color: muted, padding: 4 },
          title: { color: ink, display: true, text: model.axes.y.label, padding: { bottom: 4 } },
        },
      },
    },
  }
}

function refreshChartTheme({
  chart,
  canvas,
  model,
}: {
  chart: DataChartInstance
  canvas: HTMLCanvasElement
  model: DataChart
}): void {
  const style = getComputedStyle(canvas)
  const colors = readSeriesColors(canvas)
  const ink = cssValue(style, '--ink', '#202124')
  const muted = cssValue(style, '--muted', '#667085')
  const border = cssValue(style, '--border', '#e4e4e7')

  chart.data.datasets.forEach((dataset, seriesIndex) => {
    const color = colors[seriesIndex] ?? FALLBACK_SERIES_COLORS[seriesIndex]
    dataset.backgroundColor = model.type === 'bar' ? withAlpha(color, 0.72) : withAlpha(color, 0.14)
    dataset.borderColor = color
  })

  const x = chart.options.scales?.x
  const y = chart.options.scales?.y
  if (x) {
    x.border = { ...x.border, color: border }
    x.grid = { ...x.grid, color: border }
    x.ticks = { ...x.ticks, color: muted }
    x.title = { ...x.title, color: ink }
  }
  if (y) {
    y.border = { ...y.border, color: border }
    y.grid = { ...y.grid, color: border }
    y.ticks = { ...y.ticks, color: muted }
    y.title = { ...y.title, color: ink }
  }
  chart.update('none')
}

export function createDataChart({
  canvas,
  model,
}: {
  canvas: HTMLCanvasElement
  model: DataChart
}): DataChartHandle {
  const chart = new Chart(canvas, configurationFor({ canvas, model }))

  return {
    setSeriesVisible({ seriesIndex, visible }) {
      chart.setDatasetVisibility(seriesIndex, visible)
      chart.update('none')
    },
    focusPoint({ seriesIndex, dataIndex }) {
      const active = [{ datasetIndex: seriesIndex, index: dataIndex }]
      chart.setActiveElements(active)
      const value = model.series[seriesIndex]?.values[dataIndex]
      const x = chart.scales.x?.getPixelForValue(dataIndex)
      const y = value === undefined ? undefined : chart.scales.y?.getPixelForValue(value)
      if (x !== undefined && y !== undefined && chart.tooltip) {
        chart.tooltip.setActiveElements(active, { x, y })
      }
      chart.update('none')
    },
    clearFocus() {
      chart.setActiveElements([])
      chart.tooltip?.setActiveElements([], { x: 0, y: 0 })
      chart.update('none')
    },
    refreshTheme() {
      refreshChartTheme({ chart, canvas, model })
    },
    exportPngBlob({ scale = 2 } = {}) {
      const previousRatio = chart.options.devicePixelRatio
      chart.options.devicePixelRatio = scale
      chart.resize()
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          chart.options.devicePixelRatio = previousRatio
          chart.resize()
          if (!blob) {
            reject(new Error('Browser did not encode the chart PNG.'))
            return
          }
          resolve(blob)
        }, 'image/png')
      })
    },
    async withExportResolution(scale, run) {
      const previousRatio = chart.options.devicePixelRatio
      chart.options.devicePixelRatio = scale
      chart.resize()
      try {
        return await run()
      } finally {
        chart.options.devicePixelRatio = previousRatio
        chart.resize()
      }
    },
    destroy() {
      chart.destroy()
    },
  }
}
