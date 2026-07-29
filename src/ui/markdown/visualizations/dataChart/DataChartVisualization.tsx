import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'

import { createDataChart } from './chartJsAdapter'
import { DATA_CHART_TABLE_EXPORT_HELP_TEXT, dataChartExportImage } from './dataChartExportImage'
import {
  buildDataChartTableMatrix,
  buildTimestampedChartCsvFilename,
  formatDataChartTableCsv,
  formatDataChartTableMarkdown,
} from './dataChartTableExport'
import { CopyVisualizationShareLinkButton } from '../../../share/CopyVisualizationShareLinkButton'
import {
  buildTimestampedFilename,
  copyPngBlobToClipboard,
  copyTextToClipboard,
  downloadBlob,
  resolveExportScale,
} from '../../../utils/exportMedia'
import { buildVisualizationPngBlob, resolveVisualizationExportHelpText } from '../exportImage'
import { VisualizationExportActions } from '../VisualizationExportActions'
import { VisualizationFullscreenModal } from '../VisualizationFullscreenModal'

import type { DataChartHandle } from './chartJsAdapter'
import type { DataChart } from '../../../../modules/dataChart/domain/dataChart'
import type { MarkdownVisualizationRendererProps } from '../contract'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react'

interface ActivePoint {
  readonly seriesIndex: number
  readonly dataIndex: number
}

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 })

function visibleSeriesIndices({
  model,
  hiddenSeries,
}: {
  model: DataChart
  hiddenSeries: ReadonlySet<string>
}): readonly number[] {
  return model.series.flatMap((series, index) => (hiddenSeries.has(series.id) ? [] : [index]))
}

function activePointText({
  model,
  point,
}: {
  model: DataChart
  point: ActivePoint | null
}): string {
  if (!point) return ''
  const series = model.series[point.seriesIndex]
  const label = model.labels[point.dataIndex]
  const value = series?.values[point.dataIndex]
  if (!series || label === undefined || value === undefined) return ''
  return `${label}, ${series.label}: ${numberFormatter.format(value)}`
}

function ChartBody({
  model,
  exportImage = dataChartExportImage,
  shareBlock = null,
  allowFullscreen,
  onOpenFullscreen,
}: MarkdownVisualizationRendererProps<DataChart> & {
  allowFullscreen: boolean
  onOpenFullscreen?: () => void
}) {
  const hostRef = useRef<HTMLElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const chartRef = useRef<DataChartHandle | null>(null)
  const [hiddenSeries, setHiddenSeries] = useState<ReadonlySet<string>>(() => new Set())
  const [activePoint, setActivePoint] = useState<ActivePoint | null>(null)
  const [tableOpen, setTableOpen] = useState(false)
  const [exportFeedback, setExportFeedback] = useState<string | null>(null)
  const [exportPending, setExportPending] = useState<
    'download' | 'copy' | 'copy-table' | 'download-csv' | null
  >(null)
  const exportFeedbackTimerRef = useRef<number | null>(null)
  const descriptionId = useId()
  const keyboardHelpId = useId()
  const activeValueId = useId()
  const helpText = resolveVisualizationExportHelpText(exportImage)

  useEffect(() => {
    return () => {
      if (exportFeedbackTimerRef.current !== null) {
        window.clearTimeout(exportFeedbackTimerRef.current)
      }
    }
  }, [])

  const showExportFeedback = (message: string) => {
    setExportFeedback(message)
    if (exportFeedbackTimerRef.current !== null) {
      window.clearTimeout(exportFeedbackTimerRef.current)
    }
    exportFeedbackTimerRef.current = window.setTimeout(() => {
      exportFeedbackTimerRef.current = null
      setExportFeedback(null)
    }, 1800)
  }

  const buildChartPngBlob = async () => {
    const host = hostRef.current
    if (!host) throw new Error('Chart is not ready.')
    const scale = resolveExportScale()
    const chart = chartRef.current
    const run = () =>
      buildVisualizationPngBlob({
        host,
        exportImage,
        scale,
      })
    return chart ? chart.withExportResolution(scale, run) : run()
  }

  const handleDownloadPng = () => {
    if (exportPending) return
    setExportPending('download')
    void (async () => {
      try {
        const blob = await buildChartPngBlob()
        downloadBlob(blob, buildTimestampedFilename('chart'))
        showExportFeedback('Downloaded PNG')
      } catch (error) {
        showExportFeedback(error instanceof Error ? error.message : 'Download failed')
      } finally {
        setExportPending(null)
      }
    })()
  }

  const handleCopyPng = () => {
    if (exportPending) return
    setExportPending('copy')
    void (async () => {
      try {
        const blob = await buildChartPngBlob()
        const result = await copyPngBlobToClipboard(blob)
        if (!result.ok) {
          showExportFeedback(result.message)
          return
        }
        showExportFeedback('Copied PNG')
      } catch (error) {
        showExportFeedback(error instanceof Error ? error.message : 'Copy failed')
      } finally {
        setExportPending(null)
      }
    })()
  }

  const tableMatrix = buildDataChartTableMatrix(model)

  const handleCopyTable = () => {
    if (exportPending) return
    setExportPending('copy-table')
    void (async () => {
      try {
        const markdown = formatDataChartTableMarkdown(tableMatrix)
        const result = await copyTextToClipboard(markdown)
        if (!result.ok) {
          showExportFeedback(result.message)
          return
        }
        showExportFeedback('Copied table')
      } catch (error) {
        showExportFeedback(error instanceof Error ? error.message : 'Copy failed')
      } finally {
        setExportPending(null)
      }
    })()
  }

  const handleDownloadCsv = () => {
    if (exportPending) return
    setExportPending('download-csv')
    void (async () => {
      try {
        const csv = formatDataChartTableCsv(tableMatrix)
        downloadBlob(
          new Blob([csv], { type: 'text/csv;charset=utf-8' }),
          buildTimestampedChartCsvFilename()
        )
        showExportFeedback('Downloaded CSV')
      } catch (error) {
        showExportFeedback(error instanceof Error ? error.message : 'Download failed')
      } finally {
        setExportPending(null)
      }
    })()
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const chart = createDataChart({ canvas, model })
    chartRef.current = chart

    const refreshTheme = () => chart.refreshTheme()
    const observer = new MutationObserver(refreshTheme)
    observer.observe(document.documentElement, {
      attributeFilter: ['class', 'style'],
      attributes: true,
    })

    const app = canvas.closest('.app')
    if (app) {
      observer.observe(app, {
        attributeFilter: ['class', 'data-color-vision', 'data-render-theme'],
        attributes: true,
      })
    }

    return () => {
      observer.disconnect()
      chartRef.current = null
      chart.destroy()
    }
  }, [model])

  useEffect(() => {
    model.series.forEach((series, seriesIndex) => {
      chartRef.current?.setSeriesVisible({
        seriesIndex,
        visible: !hiddenSeries.has(series.id),
      })
    })
  }, [hiddenSeries, model.series])

  useEffect(() => {
    if (activePoint && hiddenSeries.has(model.series[activePoint.seriesIndex]?.id ?? '')) {
      chartRef.current?.clearFocus()
      setActivePoint(null)
    }
  }, [activePoint, hiddenSeries, model.series])

  const focusPoint = (point: ActivePoint) => {
    setActivePoint(point)
    chartRef.current?.focusPoint(point)
  }

  const handleCanvasKeyDown = (event: ReactKeyboardEvent<HTMLCanvasElement>) => {
    const visible = visibleSeriesIndices({ model, hiddenSeries })
    if (visible.length === 0) return

    const current: ActivePoint = activePoint ?? { seriesIndex: visible[0], dataIndex: 0 }
    const currentSeriesPosition = Math.max(0, visible.indexOf(current.seriesIndex))
    let next = current

    switch (event.key) {
      case 'ArrowLeft':
        next = { ...current, dataIndex: Math.max(0, current.dataIndex - 1) }
        break
      case 'ArrowRight':
        next = { ...current, dataIndex: Math.min(model.labels.length - 1, current.dataIndex + 1) }
        break
      case 'ArrowUp':
        next = {
          ...current,
          seriesIndex: visible[Math.max(0, currentSeriesPosition - 1)],
        }
        break
      case 'ArrowDown':
        next = {
          ...current,
          seriesIndex: visible[Math.min(visible.length - 1, currentSeriesPosition + 1)],
        }
        break
      case 'Home':
        next = { ...current, dataIndex: 0 }
        break
      case 'End':
        next = { ...current, dataIndex: model.labels.length - 1 }
        break
      default:
        return
    }

    event.preventDefault()
    focusPoint(next)
  }

  const toggleSeries = ({ seriesId }: { seriesId: string }) => {
    setHiddenSeries((current) => {
      const next = new Set(current)
      if (next.has(seriesId)) next.delete(seriesId)
      else next.add(seriesId)
      return next
    })
  }

  return (
    <figure
      ref={hostRef}
      className="markdown-data-chart"
      data-chart-type={model.type}
      data-viz-export-root
    >
      <figcaption className="data-chart-header">
        <div className="data-chart-caption-copy">
          <strong>{model.title}</strong>
          <span id={descriptionId}>{model.description}</span>
        </div>
        <VisualizationExportActions
          className="data-chart-export-actions"
          buttonClassName="data-chart-export-button"
          helpText={helpText}
          exportPending={exportPending}
          exportFeedback={exportFeedback}
          onDownload={handleDownloadPng}
          onCopy={handleCopyPng}
          tableHelpText={DATA_CHART_TABLE_EXPORT_HELP_TEXT}
          tableExportPending={exportPending}
          onCopyTable={handleCopyTable}
          onDownloadCsv={handleDownloadCsv}
          shareBlock={shareBlock}
          shareVisualizationLabel={model.title}
          leadingActions={
            allowFullscreen && onOpenFullscreen ? (
              <button
                type="button"
                className="data-chart-export-button data-chart-fullscreen-btn"
                onMouseDown={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                }}
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  onOpenFullscreen()
                }}
                aria-label="Open chart fullscreen preview"
                title="Open fullscreen preview"
              >
                <i className="fa-solid fa-expand" aria-hidden="true" />
              </button>
            ) : null
          }
        />
      </figcaption>
      {exportFeedback && (
        <div
          className="data-chart-export-feedback"
          role="status"
          aria-live="polite"
          data-export-ignore
        >
          {exportFeedback}
        </div>
      )}

      <fieldset className="data-chart-series">
        <legend>Series</legend>
        <div className="data-chart-series-options">
          {model.series.map((series, seriesIndex) => {
            const visible = !hiddenSeries.has(series.id)
            const markerStyle = {
              '--data-chart-series-color': `var(--chart-series-${seriesIndex + 1})`,
            } as CSSProperties
            return (
              <label key={series.id}>
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={() => toggleSeries({ seriesId: series.id })}
                />
                <span
                  className={`data-chart-series-marker pattern-${seriesIndex % 4}`}
                  style={markerStyle}
                  aria-hidden="true"
                />
                <span>{series.label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="data-chart-canvas-frame">
        {/* Unpadded host: Chart.js measures the canvas parent; frame padding would
            otherwise make that measurement taller than the drawable canvas. */}
        <div className="data-chart-canvas-host">
          <canvas
            ref={canvasRef}
            role="img"
            tabIndex={0}
            aria-label={`${model.title}. ${model.description}`}
            aria-describedby={`${descriptionId} ${keyboardHelpId} ${activeValueId}`}
            onFocus={() => {
              const firstVisible = visibleSeriesIndices({ model, hiddenSeries })[0]
              const point =
                activePoint ??
                (firstVisible === undefined ? null : { seriesIndex: firstVisible, dataIndex: 0 })
              if (point) focusPoint(point)
            }}
            onBlur={() => chartRef.current?.clearFocus()}
            onKeyDown={handleCanvasKeyDown}
          >
            {model.title}. {model.description}
          </canvas>
        </div>
      </div>

      <span id={keyboardHelpId} className="data-chart-visually-hidden" data-export-ignore>
        Use left and right arrow keys to move between labels. Use up and down arrow keys to move
        between visible series.
      </span>
      <span
        id={activeValueId}
        className="data-chart-visually-hidden"
        aria-live="polite"
        data-export-ignore
      >
        {activePointText({ model, point: activePoint })}
      </span>

      <details
        className="data-chart-table-details"
        onToggle={(event) => setTableOpen(event.currentTarget.open)}
      >
        <summary>Data table</summary>
        {tableOpen && (
          <div className="data-chart-table-scroll">
            <table>
              <caption>{model.title}</caption>
              <thead>
                <tr>
                  <th scope="col">{model.axes.x.label}</th>
                  {model.series.map((series) => (
                    <th scope="col" key={series.id}>
                      {series.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {model.labels.map((label, dataIndex) => (
                  <tr key={`${dataIndex}:${label}`}>
                    <th scope="row">{label}</th>
                    {model.series.map((series) => (
                      <td key={series.id}>{numberFormatter.format(series.values[dataIndex])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </figure>
  )
}

export default function DataChartVisualization({
  model,
  exportImage = dataChartExportImage,
  shareBlock = null,
  allowFullscreen = true,
}: MarkdownVisualizationRendererProps<DataChart>) {
  const [fullscreenSnapshot, setFullscreenSnapshot] = useState<DataChart | null>(null)

  const openFullscreen = useCallback(() => {
    setFullscreenSnapshot(model)
  }, [model])

  const closeFullscreen = useCallback(() => {
    setFullscreenSnapshot(null)
  }, [])

  const hasFullscreenSnapshotDrift = useMemo(
    () =>
      Boolean(fullscreenSnapshot) && JSON.stringify(fullscreenSnapshot) !== JSON.stringify(model),
    [fullscreenSnapshot, model]
  )

  const refreshFullscreenSnapshot = useCallback(() => {
    setFullscreenSnapshot(model)
  }, [model])

  return (
    <>
      <ChartBody
        model={model}
        exportImage={exportImage}
        shareBlock={shareBlock}
        allowFullscreen={allowFullscreen}
        onOpenFullscreen={allowFullscreen ? openFullscreen : undefined}
      />
      {allowFullscreen ? (
        <VisualizationFullscreenModal
          open={Boolean(fullscreenSnapshot)}
          title={fullscreenSnapshot?.title ?? model.title}
          ariaLabel="Chart fullscreen preview"
          subtitle="Snapshot is frozen while this view is open."
          onClose={closeFullscreen}
          headerActions={
            <>
              <button
                type="button"
                className="viz-fullscreen-action-btn mermaid-fullscreen-action-btn"
                onClick={refreshFullscreenSnapshot}
                disabled={!hasFullscreenSnapshotDrift}
                title="Refresh snapshot from latest editor content"
              >
                Refresh Snapshot
              </button>
              <CopyVisualizationShareLinkButton
                className="viz-fullscreen-action-btn mermaid-fullscreen-action-btn"
                block={shareBlock}
                visualizationLabel={fullscreenSnapshot?.title ?? model.title}
                variant="text"
                label="Share"
              />
            </>
          }
        >
          {fullscreenSnapshot ? (
            <div className="viz-fullscreen-chart-host">
              <ChartBody
                model={fullscreenSnapshot}
                exportImage={exportImage}
                shareBlock={shareBlock}
                allowFullscreen={false}
              />
            </div>
          ) : null}
        </VisualizationFullscreenModal>
      ) : null}
    </>
  )
}
