import { useState, useRef, useEffect } from 'react'
import { DEFAULT_CONFIG } from '../core/config'
import type { TGraphNode, TTheme, TBackgroundPattern, TLayoutAlgorithm, TLayoutDirection, TEdgeRouting, TMermaidTheme } from '../core/graphSchema'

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

    // Theme and appearance
    theme: TTheme
    onThemeChange: (theme: TTheme) => void
    background: TBackgroundPattern
    onBackgroundChange: (bg: TBackgroundPattern) => void
    mermaidTheme: TMermaidTheme
    onMermaidThemeChange: (theme: TMermaidTheme) => void

    // Layout settings
    layoutAlgorithm: TLayoutAlgorithm
    onLayoutAlgorithmChange: (algo: TLayoutAlgorithm) => void
    layoutDirection: TLayoutDirection
    onLayoutDirectionChange: (dir: TLayoutDirection) => void
    edgeRouting: TEdgeRouting
    onEdgeRoutingChange: (routing: TEdgeRouting) => void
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
                        <div className="dropdown view-dropdown">
                            <div className="section-label">Layout</div>
                            <button onClick={props.onLayout}>
                                Apply Auto Layout ({props.layoutAlgorithm})
                            </button>
                            <button onClick={props.onFit}>Fit View</button>
                            <div className="separator" />

                            <div className="section-label">Algorithm</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.layoutAlgorithm}
                                    onChange={e => props.onLayoutAlgorithmChange(e.target.value as TLayoutAlgorithm)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="layered">Layered (Hierarchical)</option>
                                    <option value="force">Force (Network)</option>
                                    {/* <option value="radial">Radial (Hub)</option> - Disabled due to freeze issues */}
                                    {/* <option value="tree">Tree</option> - Disabled */}
                                    {/* <option value="mrtree">Multi-Root Tree</option> - Disabled */}
                                    {/* <option value="box">Box</option> - Disabled */}
                                    {/* <option value="stress">Stress</option> - Disabled */}
                                </select>
                            </div>

                            <div className="section-label">Direction</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.layoutDirection}
                                    onChange={e => props.onLayoutDirectionChange(e.target.value as TLayoutDirection)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="RIGHT">Left to Right</option>
                                    <option value="DOWN">Top to Bottom</option>
                                    <option value="LEFT">Right to Left</option>
                                    <option value="UP">Bottom to Top</option>
                                </select>
                            </div>

                            <div className="section-label">Edge Routing</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.edgeRouting}
                                    onChange={e => props.onEdgeRoutingChange(e.target.value as TEdgeRouting)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="ORTHOGONAL">Orthogonal (Right angles)</option>
                                    <option value="POLYLINE">Polyline (Straight segments)</option>
                                    <option value="SPLINES">Splines (Curves)</option>
                                </select>
                            </div>

                            <div className="separator" />
                            <div className="section-label">Theme</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.theme}
                                    onChange={e => props.onThemeChange(e.target.value as TTheme)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="light">Light</option>
                                    <option value="dark">Dark</option>
                                    <option value="neutral">Neutral</option>
                                    <option value="blueprint">Blueprint</option>
                                    <option value="pastel">Pastel</option>
                                </select>
                            </div>

                            <div className="section-label">Background</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.background}
                                    onChange={e => props.onBackgroundChange(e.target.value as TBackgroundPattern)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="dots">Dots</option>
                                    <option value="lines">Lines</option>
                                    <option value="cross">Cross</option>
                                    <option value="none">None</option>
                                </select>
                            </div>

                            <div className="section-label">Mermaid Theme</div>
                            <div className="dropdown-select">
                                <select
                                    value={props.mermaidTheme}
                                    onChange={e => props.onMermaidThemeChange(e.target.value as TMermaidTheme)}
                                    onClick={e => e.stopPropagation()}
                                >
                                    <option value="default">Default</option>
                                    <option value="dark">Dark</option>
                                    <option value="forest">Forest</option>
                                    <option value="neutral">Neutral</option>
                                    <option value="base">Base</option>
                                </select>
                            </div>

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
                top: 48px; /* Below header */
                left: 0;
                right: 0;
                bottom: 0; /* Full height */
                margin-top: 0;
                width: 100%;
                border-radius: 0;
                border: none;
                border-top: 1px solid #ddd;
                overflow-y: auto;
                background: #f9f9f9; /* Slight contrast */
                box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            }
            .dropdown button, .dropdown-item {
                padding: 12px 16px; /* Larger touch targets */
                font-size: 16px;
                border-bottom: 1px solid #eee;
            }
            .section-label {
                padding: 12px 16px 4px; /* More spacing */
                font-size: 12px;
                background: #f0f0f0;
            }
            .dropdown-select {
                padding: 8px 16px;
                background: white;
            }
            .dropdown-select select {
                padding: 10px;
                font-size: 16px; /* Prevent zoom */
            }
            .menu-group {
                position: static;
            }
            /* Ensure view dropdown doesn't have min-width issues on mobile */
            .view-dropdown {
                min-width: 100%;
                max-height: none;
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
        .section-label {
          padding: 4px 16px;
          font-size: 11px;
          font-weight: 600;
          color: #888;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .dropdown-select {
          padding: 4px 8px;
        }
        .dropdown-select select {
          width: 100%;
          padding: 6px 8px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 13px;
          background: white;
          cursor: pointer;
          color: #333;
        }
        .dropdown-select select:focus {
          outline: none;
          border-color: #0d47a1;
        }
        .view-dropdown {
          min-width: 280px;
          max-height: 80vh;
          overflow-y: auto;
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
