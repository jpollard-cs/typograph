/**
 * Banner displayed when lineage mode is active.
 * Shows the direction (upstream/downstream) and provides an exit button.
 */

export interface LineageModeBannerProps {
  nodeId: string
  direction: 'upstream' | 'downstream'
  nodeLabel?: string
  onExit: () => void
}

export function LineageModeBanner({
  nodeId,
  direction,
  nodeLabel,
  onExit,
}: LineageModeBannerProps) {
  const label = nodeLabel || nodeId
  const directionText = direction === 'upstream' ? '⬆ Upstream of' : '⬇ Downstream of'

  return (
    <div className="mode-banner lineage-mode-banner">
      <span className="mode-badge" onClick={onExit} title="Click to exit lineage view">
        {directionText}: <strong>{label}</strong>
      </span>
      <button className="mode-exit-btn" onClick={onExit}>
        Exit
      </button>
      <style>{`
        .lineage-mode-banner {
          position: fixed;
          top: 56px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 8px 16px;
          background: linear-gradient(135deg, #1e3a8a, #3b82f6);
          border-radius: 24px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
          animation: slideDown 0.2s ease-out;
        }
        
        .lineage-mode-banner .mode-badge {
          color: white;
          font-size: 14px;
          cursor: pointer;
          transition: opacity 0.15s;
        }
        
        .lineage-mode-banner .mode-badge:hover {
          opacity: 0.8;
        }
        
        .lineage-mode-banner .mode-badge strong {
          font-weight: 600;
        }
        
        .lineage-mode-banner .mode-exit-btn {
          padding: 4px 12px;
          background: rgba(255, 255, 255, 0.2);
          border: 1px solid rgba(255, 255, 255, 0.3);
          border-radius: 16px;
          color: white;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.15s;
        }
        
        .lineage-mode-banner .mode-exit-btn:hover {
          background: rgba(255, 255, 255, 0.3);
        }
        
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateX(-50%) translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
          }
        }
      `}</style>
    </div>
  )
}
