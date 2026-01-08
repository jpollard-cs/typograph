interface GroupModeBannerProps {
  groupModeNodesCount: number
  onCancel: () => void
  onConfirm: () => void
}

export function GroupModeBanner({
  groupModeNodesCount,
  onCancel,
  onConfirm,
}: GroupModeBannerProps) {
  return (
    <div className="mobile-group-mode-banner">
      <div className="mobile-group-mode-badge" onClick={onCancel} title="Tap to exit group mode">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
        <span className="mobile-group-mode-text">
          {groupModeNodesCount < 2
            ? `Group Mode - Select ${2 - groupModeNodesCount} more`
            : `${groupModeNodesCount} selected`}
        </span>
      </div>
      {groupModeNodesCount >= 2 && (
        <button className="mobile-group-confirm-btn" onClick={onConfirm}>
          ✓ Create Group
        </button>
      )}
    </div>
  )
}
