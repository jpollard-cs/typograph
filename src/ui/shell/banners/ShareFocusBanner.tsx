interface ShareFocusBannerProps {
  message: string
  onDismiss?: () => void
}

export function ShareFocusBanner({ message, onDismiss }: ShareFocusBannerProps) {
  return (
    <div className="post-group-banner share-focus-banner" role="status">
      <div className="post-group-content">
        <span className="post-group-icon" aria-hidden>
          ⚠
        </span>
        <span className="post-group-text">{message}</span>
        {onDismiss && (
          <button
            type="button"
            className="post-group-close"
            onClick={onDismiss}
            aria-label="Dismiss"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  )
}
