import * as React from 'react'

import type { GraphDomainEvent } from '../modules/diagram/domain/events/GraphDomainEvent'

type Props = {
  events: GraphDomainEvent[]
  onClose: () => void
  onRestore: (index: number) => void
  currentIndex?: number
}

export function EventLogViewer({ events, onClose, onRestore, currentIndex }: Props) {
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
            const isActive = currentIndex !== undefined && i < currentIndex
            const isFuture = currentIndex !== undefined && i >= currentIndex
            return (
              <div key={i} className={`log-entry ${isFuture ? 'future' : 'active'}`}>
                <div className="entry-header">
                  <span className="index">#{i + 1}</span>
                  <span className="type">{e.type}</span>
                  <span className="time">{new Date(e.timestamp).toLocaleTimeString()}</span>
                  <button className="restore-btn" onClick={() => onRestore(i + 1)}>
                    Jump Here
                  </button>
                </div>
                <div className="payload">
                  {JSON.stringify(
                    e,
                    (key, value) => {
                      if (key === 'type' || key === 'timestamp') return undefined
                      return value
                    },
                    2
                  )}
                </div>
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
          background: white;
          width: 600px;
          height: 80vh;
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          box-shadow: 0 4px 20px rgba(0,0,0,0.2);
        }
        /* ... styles ... */
        .log-entry.future {
            opacity: 0.5;
            background: #fdfdfd;
        }
        .log-entry.active {
            border-left: 3px solid #4CAF50;
        }
        /* Keep existing styles */
        .header {
          padding: 16px;
          border-bottom: 1px solid #eee;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .header h3 { margin: 0; font-size: 16px; }
        .close-btn {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: #666;
        }
        .log-list {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          background: #f9f9f9;
        }
        .log-entry {
          background: white;
          border: 1px solid #eee;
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
          color: #888;
          min-width: 30px;
        }
        .type {
          font-weight: 600;
          color: #0d47a1;
          flex: 1;
        }
        .time {
          color: #999;
          font-size: 11px;
        }
        .restore-btn {
          padding: 2px 6px;
          font-size: 11px;
          border: 1px solid #ddd;
          background: #fff;
          border-radius: 3px;
          cursor: pointer;
        }
        .restore-btn:hover {
          background: #f0f0f0;
        }
        .payload {
          font-family: monospace;
          color: #444;
          white-space: pre-wrap;
          font-size: 11px;
          background: #f5f5f5;
          padding: 4px;
          border-radius: 2px;
          max-height: 100px;
          overflow-y: auto;
        }
        .empty {
          text-align: center;
          color: #888;
          padding: 40px;
        }
      `}</style>
    </div>
  )
}
