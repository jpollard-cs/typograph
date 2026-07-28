import { createPortal } from 'react-dom'

type Props = {
  paths: string[]
  onChoose: (path: string) => void
  onCancel: () => void
}

export function DiagramChooserModal({ paths, onChoose, onCancel }: Props) {
  return createPortal(
    <div className="modal-overlay" onClick={onCancel} role="presentation">
      <div
        className="modal-content"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-labelledby="diagram-chooser-title"
        style={{ maxWidth: 480 }}
      >
        <div className="modal-header">
          <h3 id="diagram-chooser-title">Open which document?</h3>
          <button onClick={onCancel} className="close-btn" aria-label="Cancel">
            ×
          </button>
        </div>
        <div className="modal-body">
          <p style={{ marginTop: 0 }}>Multiple Typograph documents were found in this folder.</p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {paths.map((path) => (
              <li key={path} style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  onClick={() => onChoose(path)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 12px',
                    cursor: 'pointer',
                  }}
                >
                  {path}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>,
    document.body
  )
}
