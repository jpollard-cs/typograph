import { useState, useRef, useEffect } from 'react'
import { DEFAULT_CONFIG } from '../core/config'
import type { TGraphNode } from '../core/graphSchema'

type Props = {
    onLayout: () => void
    onFit: () => void
    onAddNode: (kind: string) => void
    onDelete: () => void
    onConnect: () => void
    onUndo: () => void
    onRedo: () => void
    onPurge: () => void
    onExportJSON: () => void
    onExportSnapshot: () => void
    onImportJSON: (file: File) => void
    onShowHistory: () => void
    unsavedCount: number
    selectionCount: number
    showMinimap: boolean
    onToggleMinimap: () => void
    availableTypes: Array<{ type: string, label: string, icon?: string }>
}

export function TopMenu(props: Props) {
    const [activeMenu, setActiveMenu] = useState<string | null>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)

    const handleMouseEnter = (menu: string) => setActiveMenu(menu)
    const handleMouseLeave = () => setActiveMenu(null)

    const [filter, setFilter] = useState('')

    useEffect(() => {
        if (activeMenu !== 'insert') {
            setFilter('')
        }
    }, [activeMenu])

    const quickTypes = props.availableTypes.slice(0, 5)
    const otherTypes = props.availableTypes.filter(t =>
        t.label.toLowerCase().includes(filter.toLowerCase()) &&
        (!filter ? !quickTypes.includes(t) : true)
    )

    return (
        <div className="top-menu" ref={menuRef}>
            <div className="menu-bar">
                <div className="menu-group" onMouseEnter={() => handleMouseEnter('file')} onMouseLeave={handleMouseLeave}>
                    <button className={`menu-btn ${activeMenu === 'file' ? 'active' : ''}`}>File</button>
                    {activeMenu === 'file' && (
                        <div className="dropdown">
                            <button onClick={props.onExportJSON}>
                                Export JSON {props.unsavedCount > 0 && `(${props.unsavedCount}*)`}
                            </button>
                            <button onClick={props.onExportSnapshot}>Export Snapshot (HTML)</button>
                            <div className="separator" />
                            <button onClick={() => fileInputRef.current?.click()}>Import JSON...</button>
                            <button onClick={props.onPurge} className="danger">Clear All</button>
                        </div>
                    )}
                </div>

                <div className="menu-group" onMouseEnter={() => handleMouseEnter('edit')} onMouseLeave={handleMouseLeave}>
                    <button className={`menu-btn ${activeMenu === 'edit' ? 'active' : ''}`}>Edit</button>
                    {activeMenu === 'edit' && (
                        <div className="dropdown">
                            <button onClick={props.onDelete} disabled={props.selectionCount === 0}>Delete Selection</button>
                            <button onClick={props.onConnect} disabled={props.selectionCount !== 2}>Connect Selected</button>
                        </div>
                    )}
                </div>

                <div className="menu-group" onMouseEnter={() => handleMouseEnter('view')} onMouseLeave={handleMouseLeave}>
                    <button className={`menu-btn ${activeMenu === 'view' ? 'active' : ''}`}>View</button>
                    {activeMenu === 'view' && (
                        <div className="dropdown">
                            <button onClick={props.onLayout}>Auto Layout (ELK)</button>
                            <button onClick={props.onFit}>Fit View</button>
                            <div className="separator" />
                            <button onClick={props.onToggleMinimap}>
                                {props.showMinimap ? 'Hide' : 'Show'} Minimap
                            </button>
                        </div>
                    )}
                </div>

                <div className="menu-group" onMouseEnter={() => handleMouseEnter('history')} onMouseLeave={handleMouseLeave}>
                    <button className={`menu-btn ${activeMenu === 'history' ? 'active' : ''}`}>History</button>
                    {activeMenu === 'history' && (
                        <div className="dropdown">
                            <button onClick={props.onUndo}>Undo</button>
                            <button onClick={props.onRedo}>Redo</button>
                            <div className="separator" />
                            <button onClick={(props as any).onShowHistory}>Event Log...</button>
                        </div>
                    )}
                </div>

                <div className="menu-group" onMouseEnter={() => handleMouseEnter('insert')} onMouseLeave={handleMouseLeave}>
                    <button className={`menu-btn ${activeMenu === 'insert' ? 'active' : ''}`}>Insert</button>
                    {activeMenu === 'insert' && (
                        <div className="dropdown insert-dropdown">
                            {quickTypes.map(t => (
                                <button key={t.type} onClick={() => props.onAddNode(t.type)}>
                                    <span style={{ marginRight: 8, width: 16, display: 'inline-block', textAlign: 'center' }}>
                                        {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '🔹')}
                                    </span>
                                    {t.label}
                                </button>
                            ))}

                            <div className="separator" />

                            <div className="search-container">
                                <input
                                    className="menu-search"
                                    placeholder="Find other..."
                                    value={filter}
                                    onChange={e => setFilter(e.target.value)}
                                    autoFocus
                                    onClick={e => e.stopPropagation()}
                                />
                            </div>

                            {filter && (
                                <div className="filtered-list">
                                    {otherTypes.map(t => (
                                        <button key={t.type} onClick={() => props.onAddNode(t.type)}>
                                            <span style={{ marginRight: 8, width: 16, display: 'inline-block', textAlign: 'center' }}>
                                                {t.icon?.startsWith('fa') ? <i className={t.icon} /> : (t.icon || '🔹')}
                                            </span>
                                            {t.label}
                                        </button>
                                    ))}
                                    {otherTypes.length === 0 && <div className="no-results">No matches</div>}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <div className="toolbar-actions">
                {props.selectionCount === 2 && (
                    <button className="action-btn primary" onClick={props.onConnect}>
                        Connect Nodes
                    </button>
                )}
                {props.selectionCount > 0 && (
                    <button className="action-btn" onClick={props.onDelete}>
                        Delete ({props.selectionCount})
                    </button>
                )}
            </div>

            <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept=".json"
                onChange={e => {
                    if (e.target.files?.[0]) {
                        props.onImportJSON(e.target.files[0])
                        e.target.value = ''
                    }
                }}
            />

            <style>{`
        .top-menu {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: #fff;
          border-bottom: 1px solid #ddd;
          padding: 0 16px;
          height: 48px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
          position: relative;
          z-index: 2000; /* High z-index to stay above canvas */
          /* overflow-x: auto;  <-- MOVED TO MOBILE QUERY to prevent desktop clipping */
          white-space: nowrap; /* Prevent wrapping */
        }
        /* Hide scrollbar for cleaner look */
        .top-menu::-webkit-scrollbar {
            display: none;
        }
        .top-menu {
            -ms-overflow-style: none;
            scrollbar-width: none;
        }
        .menu-bar {
          display: flex;
          gap: 4px;
        }
        .menu-group {
          position: relative;
          height: 100%;
          display: flex;
          align-items: center;
        }
        .menu-btn {
          background: none;
          border: none;
          padding: 8px 12px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          color: #333;
          height: 32px;
          display: flex;
          align-items: center;
        }
        .menu-btn:hover, .menu-btn.active {
          background: #f0f0f0;
        }
        .dropdown {
          position: absolute;
          top: 100%;
          left: 0;
          background: #fff;
          border: 1px solid #ddd;
          border-radius: 4px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
          min-width: 200px;
          padding: 4px 0;
          display: flex;
          flex-direction: column;
          z-index: 1000; /* Increased z-index */
        }
        
        @media (max-width: 768px) {
            .top-menu {
                overflow-x: auto;
            }
            .dropdown {
                position: fixed;
                top: auto; /* Let JS or calculation handle it, or just center it */
                left: 16px; /* Simple positioning for now */
                right: auto;
                margin-top: 48px; /* Offset for header */
                top: 0; 
            }
            .menu-group {
                position: static; /* Allow dropdown to position relative to window/header */
            }
        }
        .dropdown button, .dropdown-item {
          background: none;
          border: none;
          text-align: left;
          padding: 8px 16px;
          cursor: pointer;
          color: #333;
          font-size: 14px;
          display: block;
          width: 100%;
          box-sizing: border-box;
        }
        .dropdown button:hover, .dropdown-item:hover {
          background: #f5f5f5;
        }
        .dropdown button:disabled {
          color: #aaa;
          cursor: default;
        }
        .dropdown button.danger {
          color: #d32f2f;
        }
        .separator {
          height: 1px;
          background: #eee;
          margin: 4px 0;
        }
        .search-container {
            padding: 4px 8px;
        }
        .menu-search {
            width: 100%;
            padding: 6px;
            border: 1px solid #ddd;
            border-radius: 4px;
            font-size: 13px;
            box-sizing: border-box;
        }
        .menu-search:focus {
            outline: none;
            border-color: #0d47a1;
        }
        .filtered-list {
            max-height: 200px;
            overflow-y: auto;
            border-top: 1px solid #eee;
        }
        .no-results {
            padding: 8px 16px;
            color: #999;
            font-size: 13px;
            font-style: italic;
        }
        .toolbar-actions {
          display: flex;
          gap: 8px;
        }
        .action-btn {
          padding: 6px 12px;
          border-radius: 4px;
          border: 1px solid #ddd;
          background: #fff;
          cursor: pointer;
          font-size: 13px;
        }
        .action-btn.primary {
          background: #0d47a1;
          color: white;
          border: none;
        }
        .action-btn:hover {
          background: #f5f5f5;
        }
        .action-btn.primary:hover {
          background: #1565c0;
        }
      `}</style>
        </div>
    )
}
