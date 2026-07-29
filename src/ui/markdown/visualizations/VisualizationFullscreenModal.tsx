import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Body attribute so parent Escape handlers defer to viz fullscreen. */
export const VIZ_FULLSCREEN_BODY_ATTR = 'data-viz-fullscreen-open'

/** @deprecated Prefer {@link VIZ_FULLSCREEN_BODY_ATTR}; kept for existing callers. */
export const MERMAID_FULLSCREEN_BODY_ATTR = 'data-mermaid-fullscreen-open'

export interface VisualizationFullscreenModalProps {
  readonly open: boolean
  readonly title: string
  readonly ariaLabel: string
  readonly subtitle?: string | null
  readonly onClose: () => void
  /** Extra header actions (share, refresh, …) rendered before Close. */
  readonly headerActions?: ReactNode
  readonly children: ReactNode
  readonly className?: string
}

/**
 * Shared chrome for Mermaid / chart fullscreen previews: title, optional
 * subtitle, toolbar slot, body, Escape / overlay dismiss.
 */
export function VisualizationFullscreenModal({
  open,
  title,
  ariaLabel,
  subtitle = null,
  onClose,
  headerActions,
  children,
  className,
}: VisualizationFullscreenModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Let ShareUrlModal (z-index above this overlay) own Escape first.
      if (document.querySelector('.share-url-modal-overlay')) return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, open])

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const body = document.body
    const previousOverflow = body.style.overflow
    body.style.overflow = 'hidden'
    body.setAttribute(VIZ_FULLSCREEN_BODY_ATTR, 'true')
    body.setAttribute(MERMAID_FULLSCREEN_BODY_ATTR, 'true')
    return () => {
      body.style.overflow = previousOverflow
      body.removeAttribute(VIZ_FULLSCREEN_BODY_ATTR)
      body.removeAttribute(MERMAID_FULLSCREEN_BODY_ATTR)
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={`modal-overlay viz-fullscreen-overlay mermaid-fullscreen-overlay${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal-content maximized viz-fullscreen-modal mermaid-fullscreen-modal"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header viz-fullscreen-header mermaid-fullscreen-header">
          <div className="viz-fullscreen-title-wrap mermaid-fullscreen-title-wrap">
            <h2 className="viz-fullscreen-title mermaid-fullscreen-title">{title}</h2>
            {subtitle ? (
              <span className="viz-fullscreen-subtitle mermaid-fullscreen-subtitle">
                {subtitle}
              </span>
            ) : null}
          </div>
          <div className="viz-fullscreen-actions mermaid-fullscreen-actions">
            {headerActions}
            <button
              type="button"
              className="viz-fullscreen-action-btn mermaid-fullscreen-action-btn"
              onClick={onClose}
              title="Close fullscreen preview"
              aria-label="Close"
            >
              Close
            </button>
          </div>
        </div>
        <div className="modal-body viz-fullscreen-body mermaid-fullscreen-body">{children}</div>
      </div>
    </div>,
    document.body
  )
}
