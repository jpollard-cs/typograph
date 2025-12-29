import { useEffect, useRef } from 'react'

type Props = {
    onRecover: () => void
    onDiscard: () => void
    unsavedCount: number
}

export function RecoveryAlert({ onRecover, onDiscard, unsavedCount }: Props) {
    const dialogRef = useRef<HTMLDialogElement>(null)

    useEffect(() => {
        if (dialogRef.current && !dialogRef.current.open) {
            dialogRef.current.showModal()
        }
    }, [])

    return (
        <dialog ref={dialogRef} className="recovery-dialog">
            <h3>Unsaved Changes Detected</h3>
            <p>
                We found {unsavedCount} unsaved changes from a previous session.
                Would you like to restore them?
            </p>
            <div className="actions">
                <button onClick={onDiscard} className="secondary">Discard</button>
                <button onClick={onRecover} className="primary">Restore</button>
            </div>
            <style>{`
        .recovery-dialog {
          padding: 20px;
          border: 1px solid #ccc;
          border-radius: 8px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          max-width: 400px;
          z-index: 10001; /* Must be above MobileBottomSheet and other modals */
        }
        .recovery-dialog::backdrop {
          background: rgba(0,0,0,0.4);
          z-index: 10000;
        }
        .actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 20px;
        }
        button.primary {
          background: #0d47a1;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 4px;
          cursor: pointer;
        }
        button.secondary {
          background: #f5f5f5;
          color: #333;
          border: 1px solid #ddd;
          padding: 8px 16px;
          border-radius: 4px;
          cursor: pointer;
        }
      `}</style>
        </dialog>
    )
}
