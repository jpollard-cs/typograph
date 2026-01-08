interface PostGroupBannerProps {
  onApplyLayout: () => void
  onDismiss: () => void
}

export function PostGroupBanner({ onApplyLayout, onDismiss }: PostGroupBannerProps) {
  return (
    <div className="post-group-banner">
      <div className="post-group-content">
        <span className="post-group-icon">✅</span>
        <span className="post-group-text">Group created</span>
        <button
          className="post-group-action"
          onClick={() => {
            onApplyLayout()
            onDismiss()
          }}
        >
          Apply Layout
        </button>
        <button className="post-group-close" onClick={onDismiss}>
          ✕
        </button>
      </div>
    </div>
  )
}
