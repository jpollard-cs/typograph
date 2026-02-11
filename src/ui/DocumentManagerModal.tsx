import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'

import {
  DocumentInfo,
  documentRegistry,
} from '../modules/diagram/application/services/DocumentRegistryService'

type Props = {
  onClose: () => void
  currentDocId?: string
  mode?: 'manage' | 'select'
  onSelect?: (docId: string) => void
}

export function DocumentManagerModal({ onClose, currentDocId, mode = 'manage', onSelect }: Props) {
  const [documents, setDocuments] = useState<DocumentInfo[]>([])
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [newDocTitle, setNewDocTitle] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  useEffect(() => {
    void loadDocuments()
  }, [])

  const loadDocuments = async () => {
    const docs = await documentRegistry.list()
    setDocuments(docs)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDocTitle.trim()) return

    const newId = crypto.randomUUID()
    const newDoc: DocumentInfo = {
      id: newId,
      title: newDocTitle.trim(),
      lastModified: Date.now(),
    }

    documentRegistry.register(newDoc)
    await loadDocuments()
    setNewDocTitle('')
    setIsCreating(false)

    // Switch to new document
    handleSwitch(newId)
  }

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setDeleteError(null)
    try {
      await documentRegistry.delete(id)
      await loadDocuments()

      if (id === currentDocId) {
        // If deleted current doc, reload to default
        window.location.search = ''
      }
      setConfirmDelete(null)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to delete diagram. Please try again.'
      setDeleteError(message)
    }
  }

  const handleSwitch = (id: string) => {
    if (mode === 'select') {
      onSelect?.(id)
      onClose()
      return
    }

    // If same doc, just close
    if (id === currentDocId) {
      onClose()
      return
    }

    // Force full reload to ensure clean state
    const url = new URL(window.location.href)
    url.searchParams.set('doc', id)
    window.location.href = url.toString()
  }

  // Use portal to render modal at document root
  return createPortal(
    <div className="doc-modal-overlay" onClick={onClose}>
      <div className="doc-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="doc-modal-header">
          <h3>{mode === 'select' ? 'Select Diagram to Insert' : 'My Diagrams'}</h3>
          <button onClick={onClose} className="doc-close-btn" aria-label="Close">
            ×
          </button>
        </div>

        <div className="doc-modal-subheader">
          <div className="view-toggles">
            <button
              className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
              title="List View"
            >
              <i className="fa-solid fa-list" />
            </button>
            <button
              className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid View"
            >
              <i className="fa-solid fa-border-all" />
            </button>
          </div>
          {mode === 'manage' && (
            <button className="create-btn" onClick={() => setIsCreating(true)}>
              <i className="fa-solid fa-plus" /> New Diagram
            </button>
          )}
        </div>

        {isCreating && (
          <form onSubmit={(e) => void handleCreate(e)} className="create-form">
            <input
              autoFocus
              placeholder="Diagram Title..."
              value={newDocTitle}
              onChange={(e) => setNewDocTitle(e.target.value)}
              className="doc-input"
            />
            <div className="create-actions">
              <button type="button" onClick={() => setIsCreating(false)} className="cancel-btn">
                Cancel
              </button>
              <button type="submit" className="confirm-btn" disabled={!newDocTitle.trim()}>
                Create
              </button>
            </div>
          </form>
        )}

        <div className="doc-modal-body">
          {deleteError && <div className="doc-error-banner">{deleteError}</div>}
          <div className={`doc-list ${viewMode}`}>
            {(mode === 'select'
              ? documents.filter((doc) => doc.id !== currentDocId)
              : documents
            ).map((doc) => (
              <div
                key={String(doc.id)}
                className={`doc-card ${doc.id === currentDocId ? 'active' : ''}`}
                onClick={() => handleSwitch(doc.id)}
              >
                <div className="doc-icon">
                  <i className="fa-solid fa-diagram-project" />
                </div>
                <div className="doc-info">
                  <span className="doc-title">{doc.title}</span>
                  <span className="doc-meta">
                    Last edited {new Date(doc.lastModified).toLocaleDateString()}
                  </span>
                </div>

                {mode === 'manage' &&
                  (doc.id !== confirmDelete ? (
                    <button
                      className="delete-icon-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setConfirmDelete(doc.id)
                      }}
                    >
                      <i className="fa-solid fa-trash" />
                    </button>
                  ) : (
                    <div className="delete-confirm" onClick={(e) => e.stopPropagation()}>
                      <span>Sure?</span>
                      <button className="yes-btn" onClick={(e) => void handleDelete(doc.id, e)}>
                        Yes
                      </button>
                      <button className="no-btn" onClick={() => setConfirmDelete(null)}>
                        No
                      </button>
                    </div>
                  ))}
              </div>
            ))}
            {(mode === 'select'
              ? documents.filter((doc) => doc.id !== currentDocId).length === 0
              : documents.length === 0) && <div className="empty-state">No diagrams found</div>}
          </div>
        </div>
      </div>
      <style>{`
        .doc-modal-overlay {
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.5);
            display: flex; align-items: center; justify-content: center;
            z-index: 10000;
            backdrop-filter: blur(2px);
            padding: 12px;
            box-sizing: border-box;
        }
        .doc-modal-content {
            background: var(--panel);
            width: min(600px, calc(100vw - 24px)); max-height: min(80vh, 900px);
            border-radius: 12px; display: flex; flex-direction: column;
            box-shadow: 0 10px 40px rgba(0,0,0,0.2);
            border: 1px solid var(--border);
            color: var(--ink);
            overflow: hidden;
        }
        .doc-modal-header {
            padding: 16px 20px;
            border-bottom: 1px solid var(--border);
            display: flex; justify-content: space-between; align-items: center;
        }
        .doc-modal-header h3 { margin: 0; font-size: 16px; font-weight: 600; }
        .doc-close-btn { 
            background: transparent; border: 1px solid var(--border); 
            width: 28px; height: 28px; border-radius: 50%;
            font-size: 18px; line-height: 1; cursor: pointer; color: var(--muted);
            display: flex; align-items: center; justify-content: center;
            transition: all 0.2s;
        }
        .doc-close-btn:hover { background: var(--bg-subtle); color: var(--ink); }

        .doc-modal-subheader {
            padding: 12px 20px;
            display: flex; justify-content: space-between; align-items: center;
            border-bottom: 1px solid var(--border);
            background: var(--bg-subtle);
        }
        .view-toggles { display: flex; gap: 4px; background: var(--panel); padding: 2px; border-radius: 6px; border: 1px solid var(--border); }
        .view-btn {
            background: transparent; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; color: var(--muted);
        }
        .view-btn.active { background: var(--bg-subtle); color: var(--ink); }
        
        .create-btn {
            background: var(--ink); color: var(--bg); border: none;
            padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 500;
            cursor: pointer; display: flex; align-items: center; gap: 6px;
        }
        .create-btn:hover { opacity: 0.9; }

        .create-form {
            padding: 12px 20px;
            background: var(--bg-subtle);
            border-bottom: 1px solid var(--border);
            display: flex; gap: 8px;
        }
        .doc-input {
            flex: 1; padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border);
            background: var(--panel); color: var(--ink);
        }
        .create-actions { display: flex; gap: 8px; }
        .cancel-btn, .confirm-btn {
            padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border); cursor: pointer; font-size: 12px;
        }
        .confirm-btn { background: var(--ink); color: var(--bg); border-color: var(--ink); }

        .doc-modal-body { padding: 20px; overflow-y: auto; flex: 1; min-height: 300px; }
        .doc-error-banner {
            margin-bottom: 12px;
            padding: 10px 12px;
            border: 1px solid #fca5a5;
            border-radius: 8px;
            background: rgba(239, 68, 68, 0.08);
            color: #b91c1c;
            font-size: 12px;
            font-weight: 500;
        }
        
        .doc-list.list { display: flex; flex-direction: column; gap: 8px; }
        .doc-list.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }

        .doc-card {
            background: var(--panel); border: 1px solid var(--border);
            border-radius: 8px; padding: 12px;
            cursor: pointer; transition: all 0.2s;
            position: relative;
        }
        .doc-list.list .doc-card {
            display: flex; align-items: center; gap: 12px;
        }
        .doc-list.grid .doc-card {
            display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px;aspect-ratio: 1; justify-content: center;
        }

        .doc-card:hover { border-color: var(--accent, #888); box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
        .doc-card.active { border-color: #3b82f6; background: rgba(59, 130, 246, 0.05); }

        .doc-icon { 
            width: 32px; height: 32px; background: var(--bg-subtle); border-radius: 6px;
            display: flex; align-items: center; justify-content: center; color: var(--muted);
        }
        .doc-info { flex: 1; display: flex; flex-direction: column; gap: 2px; }
        .doc-title { font-weight: 500; font-size: 14px; }
        .doc-meta { font-size: 11px; color: var(--muted); }

        .delete-icon-btn {
            background: transparent; border: none; color: var(--muted); cursor: pointer;
            padding: 6px; border-radius: 4px; opacity: 0; transition: all 0.2s;
        }
        .doc-card:hover .delete-icon-btn { opacity: 1; }
        .delete-icon-btn:hover { background: #fee; color: #f44; }

        .delete-confirm { display: flex; align-items: center; gap: 6px; font-size: 11px; }
        .yes-btn { background: #f44; color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; }
        .no-btn { background: var(--bg-subtle); border: 1px solid var(--border); padding: 4px 8px; border-radius: 4px; cursor: pointer; }

        .empty-state { text-align: center; color: var(--muted); padding: 40px; }

        @media (max-width: 768px) {
          .doc-modal-overlay {
            align-items: flex-end;
            padding: 0;
          }
          .doc-modal-content {
            width: 100vw;
            max-width: 100vw;
            max-height: min(92vh, 100vh);
            border-radius: 16px 16px 0 0;
            border-left: none;
            border-right: none;
            border-bottom: none;
          }
          .doc-modal-header {
            padding: 12px 14px;
          }
          .doc-modal-header h3 {
            font-size: 15px;
          }
          .doc-close-btn {
            width: 36px;
            height: 36px;
            font-size: 20px;
          }
          .doc-modal-subheader {
            padding: 10px 14px;
          }
          .create-btn {
            min-height: 36px;
            padding: 8px 12px;
          }
          .create-form {
            padding: 10px 14px;
            flex-direction: column;
          }
          .create-actions {
            justify-content: flex-end;
          }
          .doc-modal-body {
            padding: 12px;
            min-height: 40vh;
            -webkit-overflow-scrolling: touch;
            padding-bottom: calc(12px + env(safe-area-inset-bottom));
          }
          .doc-list.grid {
            grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
            gap: 10px;
          }
          .doc-list.list .doc-card {
            padding-right: 40px;
          }
          .delete-icon-btn {
            opacity: 1;
            position: absolute;
            top: 8px;
            right: 8px;
          }
          .delete-confirm {
            position: absolute;
            right: 8px;
            top: 8px;
            background: var(--panel);
            border: 1px solid var(--border);
            border-radius: 6px;
            padding: 4px 6px;
          }
        }
      `}</style>
    </div>,
    document.body
  )
}
