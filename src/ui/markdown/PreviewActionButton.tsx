import type { MouseEvent, ReactNode } from 'react'

export interface PreviewActionButtonProps {
  readonly className: string
  readonly label: string
  /** Hover help text; defaults to `label`. */
  readonly title?: string
  readonly pendingLabel?: string
  readonly isPending?: boolean
  readonly onActivate: () => void
  readonly children?: ReactNode
}

/**
 * A control rendered into the markdown preview that acts on the document behind it.
 *
 * Preview affordances share a failure mode worth encapsulating: letting the button take focus blurs
 * the editor, and the re-render that follows replaces the button between mousedown and mouseup, so
 * the click never lands and the panes resynchronise underneath whatever the user was aiming at.
 * Declining focus on mousedown avoids both, and leaves the caret where the user left it.
 */
export function PreviewActionButton({
  className,
  label,
  title,
  pendingLabel,
  isPending = false,
  onActivate,
  children,
}: PreviewActionButtonProps) {
  const handleMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    onActivate()
  }

  return (
    <button
      type="button"
      className={className}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      aria-label={label}
      title={title ?? label}
      disabled={isPending}
    >
      {children ?? (isPending ? (pendingLabel ?? label) : label)}
    </button>
  )
}
