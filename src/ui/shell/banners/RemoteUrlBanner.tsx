interface RemoteUrlBannerProps {
  sourceUrl: string
  onDismiss?: () => void
}

export function RemoteUrlBanner({ sourceUrl, onDismiss }: RemoteUrlBannerProps) {
  return (
    <div
      className="post-group-banner remote-url-banner"
      role="status"
      data-testid="remote-url-banner"
    >
      <div className="post-group-content">
        <span className="post-group-icon" aria-hidden="true">
          🔗
        </span>
        <span className="post-group-text">
          Loaded from URL — not saved to your library until you export.{' '}
          <span className="remote-url-banner-source" title={sourceUrl}>
            Read-only session
          </span>
        </span>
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
