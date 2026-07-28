import { useVisualizationShare } from './VisualizationShareContext'
import { PreviewActionButton } from '../markdown/PreviewActionButton'

const DEFAULT_HELP = 'Opens share dialog to copy a Typograph link focused on this diagram.'

const UNAVAILABLE_NODE_HELP = 'Cannot copy a focused share link until a single node is selected.'

const UNAVAILABLE_BLOCK_HELP =
  'Cannot resolve this diagram’s position in the node markdown for a share link.'

export interface CopyVisualizationShareLinkButtonProps {
  readonly className: string
  readonly block: string | null
  readonly nodeId?: string | null
  /** Optional label shown in ShareUrlModal viz banner. */
  readonly visualizationLabel?: string
  /** Optional short button label (text variant). */
  readonly label?: string
  readonly variant?: 'text' | 'icon'
  readonly children?: React.ReactNode
}

/**
 * Share icon/control for Option B authoring.
 * Always opens ShareUrlModal in visualization-share mode (same modal as File → Copy share link).
 */
export function CopyVisualizationShareLinkButton({
  className,
  block,
  nodeId: nodeIdProp,
  visualizationLabel,
  label = 'Copy share link',
  variant = 'icon',
  children,
}: CopyVisualizationShareLinkButtonProps) {
  const share = useVisualizationShare()

  if (!share) return null

  const nodeId = (nodeIdProp ?? share.selectedNodeId)?.trim() || null
  const canResolve = Boolean(nodeId && block)

  const helpText = !nodeId ? UNAVAILABLE_NODE_HELP : !block ? UNAVAILABLE_BLOCK_HELP : DEFAULT_HELP

  const activate = () => {
    if (!canResolve) {
      share.reportShareUnavailable(!nodeId ? UNAVAILABLE_NODE_HELP : UNAVAILABLE_BLOCK_HELP)
      return
    }
    share.openVisualizationShareModal({
      nodeId: nodeId!,
      block: block!,
      label: visualizationLabel,
    })
  }

  if (variant === 'icon') {
    return (
      <button
        type="button"
        className={className}
        onMouseDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          activate()
        }}
        aria-label={helpText}
        title={helpText}
      >
        {children ?? <i className="fa-solid fa-link" aria-hidden="true" />}
      </button>
    )
  }

  return (
    <PreviewActionButton className={className} label={helpText} onActivate={activate}>
      {children ?? label}
    </PreviewActionButton>
  )
}
