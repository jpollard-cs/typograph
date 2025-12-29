import { useReactFlow } from '@xyflow/react'
import { QuickActionsFab } from './QuickActionsFab'

interface NodeType {
  type: string
  label: string
  icon?: string
}

interface Props {
  nodeTypes: NodeType[]
  onAddNode: (type: string) => void
  onDeleteSelected?: () => void
  selectionCount?: number
}

export function MobileControlBar({ nodeTypes, onAddNode, onDeleteSelected, selectionCount = 0 }: Props) {
  const { zoomIn, zoomOut, fitView } = useReactFlow()

  return (
    <div className="mobile-control-bar">
      {/* Zoom Out Button */}
      <button 
        className="mobile-control-btn"
        onClick={() => zoomOut()}
        title="Zoom Out"
        aria-label="Zoom Out"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </button>

      {/* Zoom In Button */}
      <button 
        className="mobile-control-btn"
        onClick={() => zoomIn()}
        title="Zoom In"
        aria-label="Zoom In"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
          <line x1="11" y1="8" x2="11" y2="14" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      </button>

      {/* Fit View Button */}
      <button 
        className="mobile-control-btn"
        onClick={() => fitView({ padding: 0.2 })}
        title="Fit View"
        aria-label="Fit View"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        </svg>
      </button>

      {/* Divider */}
      <div className="mobile-control-divider" />

      {/* QuickActionsFab - integrated mode */}
      <div className="mobile-control-fab-wrapper">
        <QuickActionsFab
          nodeTypes={nodeTypes}
          onAddNode={onAddNode}
          onDeleteSelected={onDeleteSelected}
          selectionCount={selectionCount}
          mobileIntegrated={true}
        />
      </div>

      <style>{`
        .mobile-control-bar {
          display: none;
        }

        @media (max-width: 768px) {
          .mobile-control-bar {
            position: fixed;
            bottom: calc(16px + env(safe-area-inset-bottom, 0px));
            left: 50%;
            transform: translateX(-50%);
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 8px 12px;
            background: rgba(24, 24, 27, 0.92);
            backdrop-filter: blur(8px);
            border-radius: 16px;
            box-shadow: 
              0 8px 32px rgba(0, 0, 0, 0.3),
              0 4px 8px rgba(0, 0, 0, 0.2),
              inset 0 1px 0 rgba(255, 255, 255, 0.1);
            z-index: 4000;
          }

          .mobile-control-btn {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 44px;
            height: 44px;
            border: none;
            background: transparent;
            color: white;
            border-radius: 12px;
            cursor: pointer;
            transition: all 0.2s ease;
          }

          .mobile-control-btn:active {
            background: rgba(255, 255, 255, 0.15);
            transform: scale(0.95);
          }

          .mobile-control-btn svg {
            width: 20px;
            height: 20px;
          }

          .mobile-control-divider {
            width: 1px;
            height: 32px;
            background: rgba(255, 255, 255, 0.15);
            margin: 0 4px;
          }

          .mobile-control-fab-wrapper {
            display: flex;
            align-items: center;
          }
        }
      `}</style>
    </div>
  )
}
