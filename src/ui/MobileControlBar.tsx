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
  return (
    <div className="mobile-control-bar">
      {/* QuickActionsFab - integrated mode with transparent background */}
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
            justify-content: center;
            z-index: 4000;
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
