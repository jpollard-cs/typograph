import * as React from 'react'

import type { GraphDomainEvent } from '../modules/diagram/domain/events/GraphDomainEvent'

type Props = {
  events: GraphDomainEvent[]
  onClose: () => void
  onRestore: (_index: number) => void
  currentIndex?: number
}

function formatEventPayload(event: GraphDomainEvent): string {
  const seen = new WeakSet<object>()

  try {
    return JSON.stringify(
      event,
      (key, value) => {
        if (key === 'type' || key === 'timestamp') return undefined
        if (typeof value === 'bigint') return value.toString()
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular]'
          seen.add(value)
        }
        return value as unknown
      },
      2
    )
  } catch (error) {
    return `Unable to render event payload: ${error instanceof Error ? error.message : 'Unknown serialization error'}`
  }
}

export function EventLogViewer({ events, onClose, onRestore: _onRestore, currentIndex }: Props) {
  return (
    <div className="event-log-overlay">
      <div className="event-log-modal">
        <div className="header">
          <h3>Event Log ({events.length})</h3>
          <button className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="log-list">
          {events.length === 0 && <div className="empty">No events recorded.</div>}
          {events.map((e, i) => {
            const isFuture = currentIndex !== undefined && i >= currentIndex
            return (
              <div key={i} className={`log-entry ${isFuture ? 'future' : 'active'}`}>
                <div className="entry-header">
                  <span className="index">#{i + 1}</span>
                  <span className="type">{e.type}</span>
                  <span className="time">{new Date(e.timestamp).toLocaleTimeString()}</span>
                  {/* Jump Here removed for collaborative mode consistency */}
                </div>
                <div className="payload">{formatEventPayload(e)}</div>
              </div>
            )
          })}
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
          width: min(600px, calc(100vw - 24px));
          max-width: calc(100vw - 24px);
          height: min(80vh, 900px);
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 4px 20px rgba(0,0,0,0.2);
          border: 1px solid var(--border);
          color: var(--ink);
        }
        /* ... styles ... */
        .log-entry.future {
            opacity: 0.5;
            background: var(--bg-subtle);
        }
        .log-entry.active {
            border-left: 3px solid var(--accent, #4CAF50);
        }
        /* Keep existing styles */
        .header {
          padding: 16px;
          border-bottom: 1px solid var(--border);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .header h3 { margin: 0; font-size: 16px; color: var(--ink); }
        .close-btn {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: var(--muted);
        }
        .close-btn:hover {
          color: var(--ink);
        }
        .log-list {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          background: var(--bg);
          -webkit-overflow-scrolling: touch;
        }
        .log-entry {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 4px;
          margin-bottom: 8px;
          padding: 8px;
          font-size: 13px;
        }
        .entry-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 4px;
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
        .time {
          color: var(--muted);
          font-size: 11px;
        }
        .restore-btn {
          display: none;
        }
        .payload {
          font-family: monospace;
          color: var(--ink);
          white-space: pre-wrap;
          word-break: break-word;
          font-size: 11px;
          background: var(--bg-subtle);
          padding: 4px;
          border-radius: 2px;
          max-height: 100px;
          overflow-y: auto;
          border: 1px solid var(--border);
        }
        .empty {
          text-align: center;
          color: var(--muted);
          padding: 40px;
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
          }
          .header h3 {
            font-size: 15px;
          }
          .close-btn {
            width: 36px;
            height: 36px;
            font-size: 22px;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .log-list {
            padding: 12px;
          }
          .entry-header {
            flex-wrap: wrap;
            row-gap: 4px;
          }
          .type {
            width: 100%;
            flex: unset;
          }
          .payload {
            max-height: 140px;
          }
        }
      `}</style>
    </div>
  )
}
