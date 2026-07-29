import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { parseAllowedRemoteDocumentUrl } from '../core/share'

export type ShareUrlModalMode = 'open' | 'copy'

/** Focus metadata when authoring a visualization-scoped share link. */
export interface ShareUrlModalVisualizationFocus {
  readonly nodeId: string
  readonly block: string
  /** Optional human label, e.g. "Mermaid diagram" or chart title. */
  readonly label?: string
}

type Props = {
  mode: ShareUrlModalMode
  /** Prefill for copy when a remote session URL is already known. */
  initialUrl?: string
  /**
   * When set (copy mode only), modal is visualization-share: clear UI that the
   * link will focus this diagram, and submit includes node/block focus.
   */
  focus?: ShareUrlModalVisualizationFocus | null
  onClose: () => void
  /**
   * Called after allowlist validation succeeds.
   * For `open`: load the document. For `copy`: build + copy the share link.
   */
  onSubmit: (values: { url: string; integrity?: string }) => Promise<void>
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function describeBlock(block: string): string {
  const match = /^(mermaid|typograph-chart):(\d+)$/i.exec(block.trim())
  if (!match) return block
  const kind = match[1].toLowerCase() === 'mermaid' ? 'Mermaid' : 'Data chart'
  return `${kind} #${Number.parseInt(match[2], 10) + 1}`
}

export function ShareUrlModal({ mode, initialUrl = '', focus = null, onClose, onSubmit }: Props) {
  const titleId = useId()
  const helpId = useId()
  const errorId = useId()
  const focusId = useId()
  const urlInputId = useId()
  const integrityInputId = useId()
  const urlInputRef = useRef<HTMLInputElement>(null)

  const [url, setUrl] = useState(initialUrl)
  const [integrity, setIntegrity] = useState('')
  const [showIntegrity, setShowIntegrity] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  const isOpenMode = mode === 'open'
  const isVisualizationShare = mode === 'copy' && Boolean(focus?.nodeId && focus?.block)
  const title = isOpenMode
    ? 'Open from URL'
    : isVisualizationShare
      ? 'Copy link to visualization'
      : 'Copy share link'
  const submitLabel = isOpenMode ? 'Open' : 'Copy Typograph link'
  const helpText = isOpenMode
    ? 'Paste a raw HTTPS URL from raw.githubusercontent.com or gist.githubusercontent.com.'
    : isVisualizationShare
      ? 'Paste the public raw HTTPS URL for this document (GitHub raw or Gist raw). The copied Typograph link will open this visualization focused.'
      : 'Paste the public raw HTTPS URL for this document (GitHub raw or Gist raw). Host the file yourself first — Typograph only builds a link to it.'

  useEffect(() => {
    // Avoid popping the software keyboard on touch devices (esp. when this dialog
    // is opened from viz fullscreen). Fine-pointer desktops still autofocus.
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    if (window.matchMedia('(pointer: fine)').matches) {
      urlInputRef.current?.focus()
      urlInputRef.current?.select()
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [busy, onClose])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return

    setError(null)
    setCopied(false)

    const trimmedUrl = url.trim()
    if (!trimmedUrl) {
      setError('A document URL is required.')
      return
    }

    try {
      parseAllowedRemoteDocumentUrl(trimmedUrl)
    } catch (err) {
      setError(formatError(err))
      return
    }

    const trimmedIntegrity = integrity.trim()
    setBusy(true)
    try {
      await onSubmit({
        url: trimmedUrl,
        integrity: trimmedIntegrity || undefined,
      })
      if (isOpenMode) {
        onClose()
        return
      }
      setCopied(true)
    } catch (err) {
      console.error(isOpenMode ? 'Open from URL failed:' : 'Copy share link failed:', err)
      setError(formatError(err))
    } finally {
      setBusy(false)
    }
  }

  const focusLabel = focus?.label?.trim() || (focus ? describeBlock(focus.block) : null)

  return createPortal(
    <div
      className="modal-overlay share-url-modal-overlay"
      onClick={() => {
        if (!busy) onClose()
      }}
      role="presentation"
    >
      <div
        className="modal-content share-url-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={isVisualizationShare ? `${focusId} ${helpId}` : helpId}
      >
        <div className="modal-header">
          <h3 id={titleId}>{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="close-btn"
            aria-label="Close"
            disabled={busy}
          >
            ×
          </button>
        </div>

        <form className="modal-body share-url-modal-body" onSubmit={(e) => void handleSubmit(e)}>
          {isVisualizationShare && focus && (
            <div id={focusId} className="share-url-viz-banner" role="status">
              <span className="share-url-viz-badge">This visualization</span>
              <div className="share-url-viz-meta">
                <strong>{focusLabel}</strong>
                <span>
                  node <code>{focus.nodeId}</code> · block <code>{focus.block}</code>
                </span>
              </div>
            </div>
          )}

          <p id={helpId} className="share-url-help">
            {helpText}
          </p>

          <div className="form-group">
            <label htmlFor={urlInputId}>Document URL</label>
            <input
              ref={urlInputRef}
              id={urlInputId}
              className="input-field"
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://raw.githubusercontent.com/…/file.typograph.json"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value)
                setError(null)
                setCopied(false)
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : helpId}
              disabled={busy}
            />
          </div>

          {showIntegrity ? (
            <div className="form-group">
              <label htmlFor={integrityInputId}>Integrity (optional)</label>
              <input
                id={integrityInputId}
                className="input-field"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="sha256-…"
                value={integrity}
                onChange={(event) => {
                  setIntegrity(event.target.value)
                  setError(null)
                  setCopied(false)
                }}
                disabled={busy}
              />
            </div>
          ) : (
            <button
              type="button"
              className="share-url-secondary-toggle"
              onClick={() => setShowIntegrity(true)}
              disabled={busy}
            >
              Add integrity (optional)
            </button>
          )}

          {error && (
            <p id={errorId} className="share-url-error" role="alert">
              {error}
            </p>
          )}

          {copied && !error && (
            <p className="share-url-success" role="status">
              Copied
            </p>
          )}

          <div className="form-actions share-url-actions">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy || !url.trim()}>
              {busy ? (isOpenMode ? 'Opening…' : 'Copying…') : submitLabel}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        .share-url-modal-overlay {
          /* Above viz fullscreen (.mermaid-fullscreen-overlay is 12000) so share
             authored from a chart/Mermaid preview is not trapped behind it. */
          z-index: 12001;
        }
        .share-url-modal {
          width: 480px;
          max-width: 92vw;
        }
        .share-url-modal-body {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .share-url-help {
          margin: 0;
          font-size: 13px;
          line-height: 1.5;
          color: var(--muted, #71717a);
        }
        .share-url-viz-banner {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid color-mix(in oklab, #2563eb 28%, var(--border, #e4e4e7));
          background: color-mix(in oklab, #2563eb 8%, var(--panel, #fff));
        }
        .share-url-viz-badge {
          flex-shrink: 0;
          margin-top: 1px;
          padding: 2px 8px;
          border-radius: 999px;
          background: color-mix(in oklab, #2563eb 18%, var(--panel, #fff));
          color: #1d4ed8;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.02em;
          text-transform: uppercase;
        }
        .share-url-viz-meta {
          display: grid;
          gap: 2px;
          min-width: 0;
        }
        .share-url-viz-meta strong {
          font-size: 13px;
          color: var(--ink, #18181b);
        }
        .share-url-viz-meta span {
          font-size: 12px;
          color: var(--muted, #71717a);
          line-height: 1.4;
          word-break: break-word;
        }
        .share-url-viz-meta code {
          font-size: 11px;
        }
        .share-url-secondary-toggle {
          align-self: flex-start;
          background: none;
          border: none;
          padding: 0;
          font-size: 13px;
          color: var(--muted, #71717a);
          cursor: pointer;
          text-decoration: underline;
          text-underline-offset: 2px;
        }
        .share-url-secondary-toggle:hover:not(:disabled) {
          color: var(--ink, #18181b);
        }
        .share-url-secondary-toggle:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .share-url-error {
          margin: 0;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid color-mix(in oklab, #dc2626 35%, var(--border, #e4e4e7));
          background: color-mix(in oklab, #dc2626 8%, var(--panel, #fff));
          color: #b91c1c;
          font-size: 13px;
          line-height: 1.4;
        }
        .share-url-success {
          margin: 0;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid color-mix(in oklab, #16a34a 35%, var(--border, #e4e4e7));
          background: color-mix(in oklab, #16a34a 8%, var(--panel, #fff));
          color: #15803d;
          font-size: 13px;
          line-height: 1.4;
        }
        .share-url-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 4px;
          padding-top: 16px;
          border-top: 1px solid var(--border, #e4e4e7);
        }
        .share-url-actions .btn {
          padding: 10px 18px;
          border-radius: 8px;
          border: 1px solid var(--border, #e4e4e7);
          background: var(--panel, #fff);
          color: var(--ink, #18181b);
          cursor: pointer;
          font-size: 13px;
          font-weight: 500;
        }
        .share-url-actions .btn:hover:not(:disabled) {
          background: var(--bg-subtle, #f4f4f5);
        }
        .share-url-actions .btn.primary {
          background: var(--ink, #18181b);
          color: var(--bg, #fff);
          border-color: var(--ink, #18181b);
        }
        .share-url-actions .btn.primary:hover:not(:disabled) {
          opacity: 0.9;
        }
        .share-url-actions .btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
      `}</style>
    </div>,
    document.body
  )
}
