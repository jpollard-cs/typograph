import { Temporal } from '@js-temporal/polyfill'
import * as React from 'react'

import type { RuntimeErrorEntry } from './diagnostics/runtimeErrorLog'
import type { GraphDomainEvent } from '../modules/diagram/domain/events/GraphDomainEvent'

type Props = {
  events: GraphDomainEvent[]
  onClose: () => void
  onRestore: (_index: number) => void
  currentIndex?: number
  runtimeErrors?: RuntimeErrorEntry[]
  onClearRuntimeErrors?: () => void
}

function formatEventPayload(event: GraphDomainEvent): string {
  const seen = new WeakSet<object>()

  try {
    return JSON.stringify(
      event,
      (key: string, value: unknown) => {
        if (key === 'type' || key === 'timestamp') return undefined
        if (typeof value === 'bigint') return value.toString()
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular]'
          seen.add(value)
        }
        return value
      },
      2
    )
  } catch (error) {
    return `Unable to render event payload: ${error instanceof Error ? error.message : 'Unknown serialization error'}`
  }
}

function parsePayloadJson(payload: string): unknown {
  try {
    return JSON.parse(payload)
  } catch {
    return payload
  }
}

function getLocalTimeZoneId(): string {
  try {
    return Temporal.Now.timeZoneId()
  } catch {
    return 'UTC'
  }
}

function getInstantFromEpochMs(timestampMs: number | null): Temporal.Instant | null {
  if (timestampMs === null) return null
  try {
    return Temporal.Instant.fromEpochMilliseconds(timestampMs)
  } catch {
    return null
  }
}

function getEventTimestampMs(timestamp: GraphDomainEvent['timestamp']): number | null {
  if (typeof timestamp === 'number' && Number.isFinite(timestamp)) return timestamp
  if (typeof timestamp === 'string') {
    try {
      return Temporal.Instant.from(timestamp).epochMilliseconds
    } catch {
      const parsed = Date.parse(timestamp)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return null
}

function formatEventTimestamp(timestamp: GraphDomainEvent['timestamp']): string {
  const timestampMs = getEventTimestampMs(timestamp)
  const instant = getInstantFromEpochMs(timestampMs)
  if (!instant) return 'Invalid timestamp'
  const local = instant.toZonedDateTimeISO(getLocalTimeZoneId()).toPlainDateTime()
  return local.toString({ smallestUnit: 'second' }).replace('T', ' ')
}

function getNumericTimestampMs(timestamp: unknown): number | null {
  return typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : null
}

function toIsoTimestampOrNull(timestampMs: number | null): string | null {
  return getInstantFromEpochMs(timestampMs)?.toString() ?? null
}

function formatTimestampForDisplay(timestampMs: number | null): string {
  const instant = getInstantFromEpochMs(timestampMs)
  if (!instant) return 'Invalid timestamp'
  return instant.toZonedDateTimeISO(getLocalTimeZoneId()).toLocaleString()
}

function getNowIsoTimestamp(): string {
  return Temporal.Now.instant().toString()
}

function getNowFileTimestamp(): string {
  return getNowIsoTimestamp().replace(/[.:]/g, '-')
}

export function EventLogViewer({
  events,
  onClose,
  onRestore: _onRestore,
  currentIndex,
  runtimeErrors: runtimeErrorsProp = [],
  onClearRuntimeErrors,
}: Props) {
  const [copiedRuntimeErrorId, setCopiedRuntimeErrorId] = React.useState<string | null>(null)
  const [copiedEventIndex, setCopiedEventIndex] = React.useState<number | null>(null)
  const copiedResetTimer = React.useRef<number | null>(null)

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  React.useEffect(() => {
    return () => {
      if (copiedResetTimer.current !== null) {
        window.clearTimeout(copiedResetTimer.current)
      }
    }
  }, [])

  const runtimeErrors = React.useMemo(() => {
    return [...runtimeErrorsProp].sort((a, b) => b.timestamp - a.timestamp)
  }, [runtimeErrorsProp])

  const sortedEvents = React.useMemo(() => {
    return events
      .map((event, sourceIndex) => ({
        event,
        sourceIndex,
        timestampMs: getEventTimestampMs(event.timestamp),
      }))
      .sort((a, b) => {
        const aSortTs = a.timestampMs ?? Number.NEGATIVE_INFINITY
        const bSortTs = b.timestampMs ?? Number.NEGATIVE_INFINITY
        if (aSortTs !== bSortTs) return bSortTs - aSortTs
        return b.sourceIndex - a.sourceIndex
      })
  }, [events])

  const formatRuntimeErrorKind = (kind: RuntimeErrorEntry['kind']) => {
    switch (kind) {
      case 'error':
        return 'Window Error'
      case 'unhandledrejection':
        return 'Unhandled Promise'
      case 'session-abort':
        return 'Abnormal Session End'
      default:
        return 'Runtime Event'
    }
  }

  const getAbortCausePresentation = (
    likelyCause: string,
    userAgent?: string
  ): { label: string; hint?: string } => {
    const isMobileUserAgent =
      typeof userAgent === 'string' && /mobile|iphone|android/i.test(userAgent)

    switch (likelyCause) {
      case 'tab-discarded-by-browser':
        return {
          label: 'Browser discarded the tab under memory pressure.',
          hint: 'Reopen the tab and export diagnostics if this repeats frequently.',
        }
      case 'unexpected-close-during-navigation':
        return { label: 'Session ended during navigation or browser close.' }
      case 'likely-background-kill-or-crash':
        return {
          label: 'App was backgrounded and likely terminated by the OS/browser.',
          hint: isMobileUserAgent
            ? 'On mobile, this usually means the browser tab was evicted while in the background.'
            : undefined,
        }
      case 'foreground-crash-or-force-close':
        return {
          label: 'App terminated while visible (likely crash, force close, or tab kill).',
          hint: isMobileUserAgent
            ? 'On iOS/Android, this can happen when the browser kills an active tab under pressure.'
            : undefined,
        }
      case 'terminated-while-offline':
        return { label: 'Session ended while the device was offline.' }
      default:
        return { label: likelyCause }
    }
  }

  const renderRuntimeErrorDetails = (entry: RuntimeErrorEntry) => {
    const details = entry.details
    if (!details) return null

    const likelyCause = typeof details.likelyCause === 'string' ? details.likelyCause : null
    const likelyCausePresentation =
      likelyCause !== null ? getAbortCausePresentation(likelyCause, entry.userAgent) : null
    const previousHeartbeatGapMs =
      typeof details.previousHeartbeatGapMs === 'number' ? details.previousHeartbeatGapMs : null
    const navigationType =
      typeof details.navigationType === 'string' ? details.navigationType : null
    const previousTrail = Array.isArray(details.previousTrail) ? details.previousTrail : null
    const lastTrailEvent =
      previousTrail && previousTrail.length > 0 ? previousTrail[previousTrail.length - 1] : null
    const lastEventName =
      lastTrailEvent && typeof lastTrailEvent === 'object' && 'event' in lastTrailEvent
        ? String(lastTrailEvent.event)
        : null

    if (!likelyCause && previousHeartbeatGapMs === null && !navigationType && !lastEventName) {
      return null
    }

    return (
      <div className="runtime-error-context">
        {likelyCausePresentation && (
          <div>
            <span>Likely cause:</span> {likelyCausePresentation.label}
          </div>
        )}
        {likelyCausePresentation?.hint && (
          <div className="runtime-error-hint">{likelyCausePresentation.hint}</div>
        )}
        {previousHeartbeatGapMs !== null && (
          <div>
            <span>Last heartbeat gap:</span> {Math.round(previousHeartbeatGapMs / 1000)}s
          </div>
        )}
        {lastEventName && (
          <div>
            <span>Last lifecycle event:</span> {lastEventName}
          </div>
        )}
        {navigationType && (
          <div>
            <span>Navigation:</span> {navigationType}
          </div>
        )}
      </div>
    )
  }

  const copyToClipboard = React.useCallback(async (text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }

    if (typeof document === 'undefined') return
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    textarea.remove()
  }, [])

  const queueCopiedReset = React.useCallback(() => {
    if (copiedResetTimer.current !== null) {
      window.clearTimeout(copiedResetTimer.current)
    }

    copiedResetTimer.current = window.setTimeout(() => {
      setCopiedRuntimeErrorId(null)
      setCopiedEventIndex(null)
    }, 1200)
  }, [])

  const serializeRuntimeErrorEntry = React.useCallback((entry: RuntimeErrorEntry): string => {
    const timestampMs = getNumericTimestampMs(entry.timestamp)
    return JSON.stringify(
      {
        ...entry,
        isoTimestamp: toIsoTimestampOrNull(timestampMs),
        timestampValidity: timestampMs === null ? 'invalid' : 'valid',
      },
      null,
      2
    )
  }, [])

  const serializeEventEntry = React.useCallback(
    (entry: GraphDomainEvent, index: number): string => {
      const payload = formatEventPayload(entry)
      const timestampMs = getEventTimestampMs(entry.timestamp)
      return JSON.stringify(
        {
          index,
          type: entry.type,
          timestamp: entry.timestamp,
          isoTimestamp: toIsoTimestampOrNull(timestampMs),
          timestampValidity: timestampMs === null ? 'invalid' : 'valid',
          payload: parsePayloadJson(payload),
        },
        null,
        2
      )
    },
    []
  )

  const handleCopyRuntimeEntry = React.useCallback(
    async (entry: RuntimeErrorEntry) => {
      await copyToClipboard(serializeRuntimeErrorEntry(entry))
      setCopiedRuntimeErrorId(entry.id)
      setCopiedEventIndex(null)
      queueCopiedReset()
    },
    [copyToClipboard, queueCopiedReset, serializeRuntimeErrorEntry]
  )

  const handleCopyEventEntry = React.useCallback(
    async (entry: GraphDomainEvent, index: number) => {
      await copyToClipboard(serializeEventEntry(entry, index))
      setCopiedEventIndex(index)
      setCopiedRuntimeErrorId(null)
      queueCopiedReset()
    },
    [copyToClipboard, queueCopiedReset, serializeEventEntry]
  )

  const effectiveCurrentIndex =
    typeof currentIndex === 'number' && Number.isFinite(currentIndex) && currentIndex > 0
      ? Math.min(currentIndex, events.length)
      : events.length
  const hasHistoryCursor = events.length > 0

  const handleDownloadRuntimeErrors = React.useCallback(() => {
    if (runtimeErrors.length === 0 || typeof document === 'undefined') return

    const payload = {
      exportedAt: getNowIsoTimestamp(),
      count: runtimeErrors.length,
      entries: runtimeErrors.map((entry) => ({
        ...entry,
        isoTimestamp: toIsoTimestampOrNull(getNumericTimestampMs(entry.timestamp)),
        timestampValidity: getNumericTimestampMs(entry.timestamp) === null ? 'invalid' : 'valid',
      })),
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `typograph-runtime-diagnostics-${getNowFileTimestamp()}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }, [runtimeErrors])

  const handleDownloadEvents = React.useCallback(() => {
    if (sortedEvents.length === 0 || typeof document === 'undefined') return

    const payload = {
      exportedAt: getNowIsoTimestamp(),
      count: sortedEvents.length,
      cursor: effectiveCurrentIndex,
      entries: sortedEvents.map(({ event: entry, sourceIndex }, displayIndex) => ({
        index: displayIndex,
        sourceIndex,
        type: entry.type,
        timestamp: entry.timestamp,
        isoTimestamp: toIsoTimestampOrNull(getEventTimestampMs(entry.timestamp)),
        timestampValidity: getEventTimestampMs(entry.timestamp) === null ? 'invalid' : 'valid',
        payload: parsePayloadJson(formatEventPayload(entry)),
      })),
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `typograph-event-log-${getNowFileTimestamp()}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }, [effectiveCurrentIndex, sortedEvents])

  return (
    <div
      className="event-log-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="event-log-modal" role="dialog" aria-modal="true" aria-label="Event Log">
        <div className="header">
          <div className="event-log-heading">
            <h3>Event Log ({events.length})</h3>
          </div>
          <div className="event-log-controls">
            <button
              type="button"
              className="event-log-icon-btn"
              onClick={handleDownloadEvents}
              disabled={events.length === 0}
              aria-label="Download event log as JSON"
              title="Download event log as JSON"
            >
              <i className="fa-solid fa-download" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="event-log-close-btn"
              onClick={onClose}
              aria-label="Close Event Log"
              title="Close Event Log"
            >
              <span aria-hidden>×</span>
              <span className="event-log-close-label">Close</span>
            </button>
          </div>
        </div>

        {runtimeErrors.length > 0 && (
          <div className="runtime-errors-section">
            <div className="runtime-errors-header">
              <strong>Runtime Diagnostics ({runtimeErrors.length})</strong>
              <div className="runtime-errors-actions">
                <button
                  type="button"
                  className="runtime-download-btn"
                  onClick={handleDownloadRuntimeErrors}
                >
                  Download JSON
                </button>
                {onClearRuntimeErrors && (
                  <button
                    type="button"
                    className="runtime-clear-btn"
                    onClick={onClearRuntimeErrors}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="runtime-errors-list">
              {runtimeErrors.map((entry) => (
                <div key={entry.id} className="runtime-error-entry">
                  <div className="runtime-error-meta">
                    <span className="runtime-error-kind">{formatRuntimeErrorKind(entry.kind)}</span>
                    <span className="runtime-error-time">
                      {formatTimestampForDisplay(getNumericTimestampMs(entry.timestamp))}
                    </span>
                  </div>
                  <div className="runtime-error-message">{entry.message}</div>
                  <div className="runtime-error-actions">
                    <button
                      type="button"
                      className="runtime-copy-btn"
                      aria-label={`Copy runtime entry ${entry.id}`}
                      title={`Copy runtime entry ${entry.id}`}
                      onClick={() => {
                        void handleCopyRuntimeEntry(entry)
                      }}
                    >
                      <i
                        className={`fa-solid ${copiedRuntimeErrorId === entry.id ? 'fa-check' : 'fa-copy'}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  {entry.source && (
                    <div className="runtime-error-source">
                      <span>Source:</span> {entry.source}
                      {typeof entry.line === 'number' && `:${entry.line}`}
                      {typeof entry.column === 'number' && `:${entry.column}`}
                    </div>
                  )}
                  {renderRuntimeErrorDetails(entry)}
                  {entry.stack && <pre className="runtime-error-stack">{entry.stack}</pre>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="log-list">
          {events.length === 0 && <div className="empty">No events recorded.</div>}
          {sortedEvents.map(({ event, sourceIndex }, i) => {
            const isFuture = hasHistoryCursor && sourceIndex >= effectiveCurrentIndex
            const isCurrent =
              hasHistoryCursor &&
              effectiveCurrentIndex > 0 &&
              sourceIndex === effectiveCurrentIndex - 1

            return (
              <div
                key={`${sourceIndex}-${event.type}-${event.timestamp}`}
                className={`log-entry ${isFuture ? 'future' : ''}`}
              >
                <div className="entry-header">
                  <span className="index">#{i + 1}</span>
                  <span className="type">{event.type}</span>
                  {isCurrent && <span className="entry-state-badge current">Current</span>}
                  {isFuture && <span className="entry-state-badge future">Undone</span>}
                  <span className="time">{formatEventTimestamp(event.timestamp)}</span>
                  <button
                    type="button"
                    className="event-copy-btn"
                    onClick={() => {
                      void handleCopyEventEntry(event, sourceIndex)
                    }}
                    aria-label={`Copy event ${i + 1}`}
                    title={`Copy event ${i + 1}`}
                  >
                    <i
                      className={`fa-solid ${copiedEventIndex === sourceIndex ? 'fa-check' : 'fa-copy'}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <div className="payload">{formatEventPayload(event)}</div>
              </div>
            )
          })}
        </div>

        <div className="event-log-mobile-actions">
          <button
            type="button"
            className="event-log-mobile-close-btn"
            onClick={onClose}
            aria-label="Close Event Log"
          >
            Close
          </button>
        </div>
      </div>

      <style>{`
        .event-log-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0,0,0,0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10000;
        }

        .event-log-modal {
          background: var(--panel);
          width: min(760px, calc(100vw - 24px));
          max-width: calc(100vw - 24px);
          height: min(84vh, 960px);
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 4px 20px rgba(0,0,0,0.2);
          border: 1px solid var(--border);
          color: var(--ink);
        }

        .header {
          padding: 14px 16px;
          border-bottom: 1px solid var(--border);
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }

        .event-log-heading {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .header h3 {
          margin: 0;
          font-size: 16px;
          color: var(--ink);
        }

        .runtime-errors-actions {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .event-log-controls {
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .event-log-icon-btn {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: var(--panel);
          border: 1px solid var(--border);
          color: var(--ink);
          cursor: pointer;
        }

        .event-log-close-btn {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 999px;
          color: var(--ink);
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          font-weight: 600;
          line-height: 1;
          cursor: pointer;
          padding: 6px 10px;
        }

        .event-log-close-btn > span[aria-hidden='true'] {
          font-size: 16px;
          transform: translateY(-0.5px);
        }

        .event-log-close-btn:hover {
          border-color: var(--accent);
          color: var(--accent);
          background: var(--bg-subtle);
        }

        .event-log-close-label {
          display: inline-block;
        }

        .event-copy-btn,
        .runtime-download-btn,
        .runtime-copy-btn,
        .runtime-clear-btn,
        .event-log-mobile-close-btn {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 6px;
          color: var(--ink);
          font-size: 11px;
          font-weight: 600;
          padding: 4px 8px;
          cursor: pointer;
          line-height: 1.2;
        }

        .event-log-icon-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .event-log-icon-btn:hover:not(:disabled),
        .event-copy-btn:hover,
        .runtime-download-btn:hover,
        .runtime-copy-btn:hover,
        .runtime-clear-btn:hover,
        .event-log-mobile-close-btn:hover {
          border-color: var(--accent);
          color: var(--accent);
          background: var(--bg-subtle);
        }

        .log-list {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          background: var(--bg);
          -webkit-overflow-scrolling: touch;
        }

        .runtime-errors-section {
          border-bottom: 1px solid var(--border);
          background: color-mix(in srgb, var(--panel) 88%, #ef4444 12%);
          padding: 10px 12px;
        }

        .runtime-errors-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 8px;
          color: var(--ink);
          gap: 8px;
          flex-wrap: wrap;
        }

        .runtime-errors-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
          max-height: 180px;
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          padding-right: 2px;
        }

        .runtime-error-entry {
          border: 1px solid var(--border);
          background: var(--panel);
          border-radius: 6px;
          padding: 8px;
          color: var(--ink);
          box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 6%, transparent);
        }

        .runtime-error-meta {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 8px;
          margin-bottom: 4px;
        }

        .runtime-error-kind {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: #b91c1c;
        }

        .runtime-error-time {
          font-size: 11px;
          color: var(--muted);
        }

        .runtime-error-message {
          font-size: 12px;
          margin-bottom: 6px;
          white-space: pre-wrap;
          word-break: break-word;
        }

        .runtime-error-actions {
          display: flex;
          justify-content: flex-end;
          margin-bottom: 6px;
        }

        .runtime-error-source {
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 4px;
          word-break: break-word;
        }

        .runtime-error-source > span {
          font-weight: 600;
          color: var(--ink);
        }

        .runtime-error-context {
          display: flex;
          flex-direction: column;
          gap: 2px;
          font-size: 11px;
          color: var(--muted);
          margin-bottom: 4px;
        }

        .runtime-error-context > div > span {
          font-weight: 600;
          color: var(--ink);
        }

        .runtime-error-hint {
          color: var(--muted);
          font-style: italic;
        }

        .runtime-error-stack {
          margin: 0;
          padding: 6px;
          border: 1px solid var(--border);
          border-radius: 4px;
          background: var(--bg-subtle);
          color: var(--ink);
          white-space: pre-wrap;
          word-break: break-word;
          font-size: 11px;
          max-height: 120px;
          overflow-y: auto;
        }

        .log-entry {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 6px;
          margin-bottom: 8px;
          padding: 8px;
          font-size: 13px;
        }

        .log-entry.future {
          opacity: 0.6;
          background: var(--bg-subtle);
        }

        .entry-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 6px;
          flex-wrap: wrap;
        }

        .index {
          font-weight: bold;
          color: var(--muted);
          min-width: 30px;
        }

        .type {
          font-weight: 600;
          color: var(--accent);
          flex: 1;
        }

        .entry-state-badge {
          display: inline-flex;
          align-items: center;
          border-radius: 999px;
          border: 1px solid var(--border);
          padding: 2px 7px;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }

        .entry-state-badge.current {
          color: var(--accent);
          border-color: color-mix(in oklab, var(--accent), transparent 45%);
          background: color-mix(in oklab, var(--accent), transparent 90%);
        }

        .entry-state-badge.future {
          color: var(--muted);
          border-color: var(--border);
          background: var(--bg-subtle);
        }

        .time {
          color: var(--muted);
          font-size: 11px;
          margin-left: auto;
        }

        .event-copy-btn,
        .runtime-copy-btn {
          min-width: 30px;
          min-height: 26px;
          padding: 4px 6px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .payload {
          font-family: monospace;
          color: var(--ink);
          white-space: pre-wrap;
          word-break: break-word;
          font-size: 11px;
          background: var(--bg-subtle);
          padding: 6px;
          border-radius: 4px;
          max-height: 140px;
          overflow-y: auto;
          border: 1px solid var(--border);
        }

        .empty {
          text-align: center;
          color: var(--muted);
          padding: 40px;
        }

        .event-log-mobile-actions {
          display: none;
        }

        .event-log-mobile-close-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          min-height: 42px;
          border-radius: 10px;
          font-size: 14px;
        }

        @media (max-width: 768px) {
          .event-log-overlay {
            align-items: flex-end;
            padding: 0;
          }

          .event-log-modal {
            width: 100vw;
            max-width: 100vw;
            height: min(92vh, 100vh);
            border-radius: 16px 16px 0 0;
            border-left: none;
            border-right: none;
            border-bottom: none;
          }

          .header {
            padding: 12px 14px;
            flex-wrap: wrap;
          }

          .header h3 {
            font-size: 15px;
          }

          .event-log-heading,
          .event-log-controls {
            width: 100%;
          }

          .event-log-controls {
            justify-content: flex-end;
          }

          .event-log-close-btn {
            min-height: 40px;
            min-width: 40px;
            padding: 8px 10px;
            font-size: 14px;
            margin-left: auto;
          }

          .log-list {
            padding: 12px;
          }

          .type {
            width: 100%;
            flex: unset;
          }

          .time {
            margin-left: 0;
          }

          .event-copy-btn {
            margin-left: auto;
          }

          .event-log-mobile-actions {
            display: flex;
            padding: 10px 12px 12px;
            border-top: 1px solid var(--border);
            background: var(--panel);
          }
        }
      `}</style>
    </div>
  )
}
