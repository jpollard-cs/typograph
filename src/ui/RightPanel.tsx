import { TypeManager } from './TypeManager'
import * as React from 'react'
import { useState, useEffect, useRef, useCallback } from 'react'
import type { TGraphDoc, TGraphNode, TGraphEdge } from '../core/graphSchema'
import mermaid from 'mermaid'
import Editor from 'react-simple-code-editor'
import { highlight, languages } from 'prismjs'
import 'prismjs/components/prism-markdown'
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-bash'
import 'prismjs/components/prism-yaml'
import 'prismjs/themes/prism.css'
import { MermaidDiagram } from './MermaidDiagram'

// Define Mermaid syntax for Prism
languages.mermaid = {
    'comment': /%%.*/,
    'string': {
        pattern: /"[^"]*"/,
        greedy: true
    },
    'keyword': /\b(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|subgraph|end|participant|actor|class|style|click|linkStyle)\b/,
    'arrow': /-->|---|-.->|===|==>|==|-.|<-|--/,
    'operator': /[|<>]/,
    'punctuation': /[\[\](){};]/,
    'variable': /\b[A-Za-z_][A-Za-z0-9_]*\b/
}

export type PanelMode = 'hidden' | 'half' | 'full'
export type DesktopPanelMode = 'hidden' | 'quarter' | 'half' | 'full'

type Props = {
    doc: TGraphDoc
    onTitleChange: (title: string) => void
    nodes: any[]
    edges: any[]
    onNodeChange: (id: string, patch: Partial<TGraphNode>) => void
    onEdgeChange: (id: string, patch: Partial<TGraphEdge>) => void
    onAddType: (t: any) => void
    onDeleteType: (typeId: string) => void
    // Mobile panel mode control (optional for backwards compatibility)
    panelMode?: PanelMode
    onPanelModeChange?: (mode: PanelMode) => void
    // Desktop panel mode control
    desktopPanelMode?: DesktopPanelMode
    onDesktopPanelModeChange?: (mode: DesktopPanelMode) => void
    // When rendered inside MobileBottomSheet, hide internal mobile controls
    isMobileSheet?: boolean
}

export function RightPanel({ doc, onTitleChange, nodes, edges, onNodeChange, onEdgeChange, onAddType, onDeleteType, panelMode, onPanelModeChange, desktopPanelMode, onDesktopPanelModeChange, isMobileSheet }: Props) {
    const selectedNode = nodes.find(n => n.selected)
    const selectedEdge = edges.find(e => e.selected)
    const [showTypeManager, setShowTypeManager] = useState(false)
    const [customWidth, setCustomWidth] = useState<number | null>(null)
    const [isResizing, setIsResizing] = useState(false)
    const [isMobile, setIsMobile] = useState(false)
    const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200)
    
    // Internal panel state for when not controlled externally
    const [internalMode, setInternalMode] = useState<PanelMode>('hidden')
    const [internalDesktopMode, setInternalDesktopMode] = useState<DesktopPanelMode>('quarter')
    
    // Use external control if provided, otherwise internal
    const currentMode = panelMode ?? internalMode
    const setMode = onPanelModeChange ?? setInternalMode
    const currentDesktopMode = desktopPanelMode ?? internalDesktopMode
    const setDesktopMode = onDesktopPanelModeChange ?? setInternalDesktopMode

    // Calculate width based on desktop mode
    const getDesktopWidth = useCallback(() => {
        if (customWidth !== null) return customWidth
        switch (currentDesktopMode) {
            case 'hidden': return 0
            case 'quarter': return Math.max(280, windowWidth * 0.25)
            case 'half': return Math.max(400, windowWidth * 0.5)
            case 'full': return windowWidth
            default: return 340
        }
    }, [currentDesktopMode, customWidth, windowWidth])

    const startResizing = useCallback((mouseDownEvent: React.MouseEvent) => {
        setIsResizing(true)
        // Clear custom width when starting to resize
        setCustomWidth(null)
    }, [])

    const stopResizing = useCallback(() => {
        setIsResizing(false)
    }, [])

    const resize = useCallback((mouseMoveEvent: MouseEvent) => {
        if (isResizing) {
            const newWidth = window.innerWidth - mouseMoveEvent.clientX
            if (newWidth > 200 && newWidth < window.innerWidth) {
                setCustomWidth(newWidth)
            }
        }
    }, [isResizing])

    useEffect(() => {
        window.addEventListener("mousemove", resize)
        window.addEventListener("mouseup", stopResizing)
        return () => {
            window.removeEventListener("mousemove", resize)
            window.removeEventListener("mouseup", stopResizing)
        }
    }, [resize, stopResizing])

    // Detect mobile and handle resize
    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 768
            setIsMobile(mobile)
            setWindowWidth(window.innerWidth)
        }
        handleResize()
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    // Reset custom width when changing modes
    useEffect(() => {
        setCustomWidth(null)
    }, [currentDesktopMode])
    
    // Cycle through mobile panel modes
    const cyclePanelMode = useCallback(() => {
        const modes: PanelMode[] = ['hidden', 'half', 'full']
        const currentIndex = modes.indexOf(currentMode)
        const nextIndex = (currentIndex + 1) % modes.length
        setMode(modes[nextIndex])
    }, [currentMode, setMode])
    
    // Get panel mode icon
    const getPanelModeIcon = () => {
        switch (currentMode) {
            case 'hidden': return '▲'
            case 'half': return '◼'
            case 'full': return '▼'
        }
    }
    
    const getPanelModeLabel = () => {
        switch (currentMode) {
            case 'hidden': return 'Show Panel'
            case 'half': return 'Full Screen'
            case 'full': return 'Hide Panel'
        }
    }

    // Determine visibility for mobile vs desktop
    const showPanel = isMobileSheet ? true : (isMobile ? currentMode !== 'hidden' : currentDesktopMode !== 'hidden')
    
    // Desktop width
    const desktopWidth = getDesktopWidth()
    
    // If rendered inside MobileBottomSheet, return simplified content
    if (isMobileSheet) {
        return (
            <div className="right-panel-content">
                {showTypeManager && (
                    <TypeManager
                        doc={doc}
                        onClose={() => setShowTypeManager(false)}
                        onAddType={t => { onAddType(t); setShowTypeManager(false) }}
                        onDeleteType={onDeleteType}
                    />
                )}

                <div className="panel-section">
                    <h3 className="panel-title">Document</h3>
                    <div className="form-group">
                        <label>Title</label>
                        <input
                            className="input-field"
                            value={doc.title}
                            onChange={e => onTitleChange(e.target.value)}
                            placeholder="Untitled Diagram"
                        />
                    </div>
                    <button className="btn-secondary" onClick={() => setShowTypeManager(true)}>
                        Manage Node Types
                    </button>
                </div>

                <div className="panel-divider" />

                <div className="panel-section properties-section">
                    <h3 className="panel-title">Properties</h3>

                    {!selectedNode && !selectedEdge && (
                        <div className="empty-state">
                            Select a node or edge to edit its properties.
                        </div>
                    )}

                    {selectedNode && (
                        <NodeEditor key={selectedNode.id} node={selectedNode} onChange={onNodeChange} doc={doc} />
                    )}

                    {selectedEdge && (
                        <EdgeEditor key={selectedEdge.id} edge={selectedEdge} onChange={onEdgeChange} />
                    )}
                </div>
            </div>
        )
    }
    
    return (
        <div 
            className={`right ${currentDesktopMode === 'hidden' && !isMobile ? 'desktop-hidden' : ''} ${currentDesktopMode === 'full' && !isMobile ? 'desktop-full' : ''} ${isMobile ? `mobile-mode-${currentMode}` : ''}`} 
            style={{ 
                width: isMobile ? undefined : (currentDesktopMode === 'hidden' ? 0 : desktopWidth),
                minWidth: isMobile ? undefined : (currentDesktopMode === 'hidden' ? 0 : undefined)
            }}
        >
            {/* Resize handle - only show when not hidden and not full */}
            {currentDesktopMode !== 'hidden' && currentDesktopMode !== 'full' && !isMobile && (
                <div
                    className={`resize-handle ${isResizing ? 'resizing' : ''}`}
                    onMouseDown={startResizing}
                />
            )}

            {/* Desktop hidden state - show tab to reopen */}
            {currentDesktopMode === 'hidden' && !isMobile && (
                <button
                    className="panel-reopen-tab"
                    onClick={() => setDesktopMode('quarter')}
                    title="Open Document Panel"
                >
                    <span className="tab-icon">◀</span>
                    <span className="tab-label">DOC</span>
                </button>
            )}

            {/* Desktop panel mode controls */}
            {currentDesktopMode !== 'hidden' && !isMobile && (
                <div className="desktop-panel-controls">
                    <div className="panel-mode-buttons">
                        <button
                            className={`mode-btn ${currentDesktopMode === 'quarter' ? 'active' : ''}`}
                            onClick={() => setDesktopMode('quarter')}
                            title="Quarter width (25%)"
                        >
                            ¼
                        </button>
                        <button
                            className={`mode-btn ${currentDesktopMode === 'half' ? 'active' : ''}`}
                            onClick={() => setDesktopMode('half')}
                            title="Half width (50%)"
                        >
                            ½
                        </button>
                        <button
                            className={`mode-btn ${currentDesktopMode === 'full' ? 'active' : ''}`}
                            onClick={() => setDesktopMode('full')}
                            title="Full width"
                        >
                            ⬛
                        </button>
                        <button
                            className="mode-btn close-btn"
                            onClick={() => setDesktopMode('hidden')}
                            title="Hide panel"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}
            
            {/* Mobile panel controls - floating circular buttons showing non-active states */}
            {isMobile && !isMobileSheet && (
                <div className="mobile-panel-fab-container">
                    {currentMode !== 'hidden' && (
                        <button 
                            className="mobile-panel-fab"
                            onClick={() => setMode('hidden')}
                            title="Hide panel"
                            aria-label="Hide panel"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M6 9l6 6 6-6"/>
                            </svg>
                        </button>
                    )}
                    {currentMode !== 'half' && (
                        <button 
                            className="mobile-panel-fab"
                            onClick={() => setMode('half')}
                            title="Half screen"
                            aria-label="Half screen"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="3" y="3" width="18" height="18" rx="2"/>
                                <line x1="3" y1="12" x2="21" y2="12"/>
                            </svg>
                        </button>
                    )}
                    {currentMode !== 'full' && (
                        <button 
                            className="mobile-panel-fab"
                            onClick={() => setMode('full')}
                            title="Full screen"
                            aria-label="Full screen"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="3" y="3" width="18" height="18" rx="2"/>
                            </svg>
                        </button>
                    )}
                </div>
            )}

            {showPanel && (
                <div className="right-panel">
                    {showTypeManager && (
                        <TypeManager
                            doc={doc}
                            onClose={() => setShowTypeManager(false)}
                            onAddType={t => { onAddType(t); setShowTypeManager(false) }}
                            onDeleteType={onDeleteType}
                        />
                    )}

                    <div className="panel-section">
                        <h3 className="panel-title">Document</h3>
                        <div className="form-group">
                            <label>Title</label>
                            <input
                                className="input-field"
                                value={doc.title}
                                onChange={e => onTitleChange(e.target.value)}
                                placeholder="Untitled Diagram"
                            />
                        </div>
                        <button className="btn-secondary" onClick={() => setShowTypeManager(true)}>
                            Manage Node Types
                        </button>
                    </div>

                    <div className="panel-divider" />

                    <div className="panel-section properties-section">
                        <h3 className="panel-title">Properties</h3>

                        {!selectedNode && !selectedEdge && (
                            <div className="empty-state">
                                Select a node or edge to edit its properties.
                            </div>
                        )}

                        {selectedNode && (
                            <NodeEditor key={selectedNode.id} node={selectedNode} onChange={onNodeChange} doc={doc} />
                        )}

                        {selectedEdge && (
                            <EdgeEditor key={selectedEdge.id} edge={selectedEdge} onChange={onEdgeChange} />
                        )}
                    </div>
                </div>
            )}

            <style>{`
                /* Desktop panel hidden state - tab to reopen */
                .panel-reopen-tab {
                    position: absolute;
                    right: 0;
                    top: 50%;
                    transform: translateX(0) translateY(-50%);
                    width: 28px;
                    height: 80px;
                    background: var(--panel, #fff);
                    border: 1px solid var(--muted, #ddd);
                    border-right: none;
                    border-radius: 8px 0 0 8px;
                    cursor: pointer;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    font-size: 10px;
                    color: var(--ink, #666);
                    z-index: 102;
                    box-shadow: -2px 0 8px rgba(0,0,0,0.1);
                    transition: all 0.2s ease;
                }
                .panel-reopen-tab:hover {
                    width: 32px;
                    background: var(--bg, #f5f5f5);
                }
                .panel-reopen-tab .tab-icon {
                    font-size: 12px;
                }
                .panel-reopen-tab .tab-label {
                    writing-mode: vertical-rl;
                    text-orientation: mixed;
                    font-size: 11px;
                    font-weight: 500;
                }
                
                .right.desktop-hidden {
                    width: 0 !important;
                    min-width: 0 !important;
                    border-left: none;
                    overflow: visible !important;
                }
                
                .right.desktop-full {
                    position: fixed;
                    top: 48px;
                    right: 0;
                    bottom: 0;
                    z-index: 500;
                }
                
                /* Desktop panel mode controls */
                .desktop-panel-controls {
                    position: sticky;
                    top: 0;
                    z-index: 10;
                    background: var(--panel, #fff);
                    border-bottom: 1px solid var(--muted, #e5e7eb);
                    padding: 8px 12px;
                    display: flex;
                    justify-content: center;
                }
                
                .panel-mode-buttons {
                    display: flex;
                    gap: 4px;
                    background: var(--bg, #f5f5f5);
                    padding: 4px;
                    border-radius: 8px;
                }
                
                .panel-mode-buttons .mode-btn {
                    width: 36px;
                    height: 32px;
                    border: none;
                    border-radius: 6px;
                    background: transparent;
                    color: var(--ink, #666);
                    font-size: 14px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                
                .panel-mode-buttons .mode-btn:hover {
                    background: var(--panel, #fff);
                }
                
                .panel-mode-buttons .mode-btn.active {
                    background: var(--panel, #fff);
                    color: var(--accent, #16a34a);
                    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                }
                
                .panel-mode-buttons .mode-btn.close-btn {
                    color: var(--ink, #999);
                    margin-left: 4px;
                }
                
                .panel-mode-buttons .mode-btn.close-btn:hover {
                    color: #dc2626;
                    background: #fee2e2;
                }
                
                /* Mobile panel controls */
                .mobile-panel-controls {
                    display: none;
                }
                
                @media (max-width: 768px) {
                    .panel-toggle.desktop-toggle {
                        display: none;
                    }
                    
                    /* Mobile floating panel buttons */
                    .mobile-panel-fab-container {
                        position: fixed;
                        bottom: calc(16px + env(safe-area-inset-bottom, 0px));
                        right: 16px;
                        display: flex;
                        flex-direction: column;
                        gap: 12px;
                        z-index: 5000;
                    }
                    
                    .mobile-panel-fab {
                        width: 48px;
                        height: 48px;
                        border-radius: 50%;
                        border: none;
                        background: #18181b;
                        color: white;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        cursor: pointer;
                        box-shadow: 
                            0 2px 8px rgba(0,0,0,0.2),
                            0 4px 16px rgba(0,0,0,0.1);
                        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    }
                    
                    .mobile-panel-fab:active {
                        transform: scale(0.92);
                        box-shadow: 0 1px 4px rgba(0,0,0,0.2);
                    }
                    
                    .mobile-panel-fab svg {
                        width: 20px;
                        height: 20px;
                    }
                    
                    /* Mobile panel modes */
                    .right.mobile-mode-hidden {
                        height: 0 !important;
                        min-height: 0 !important;
                        max-height: 0 !important;
                        overflow: hidden;
                        border: none;
                        pointer-events: none; /* Don't intercept clicks when hidden */
                    }
                    
                    .right.mobile-mode-hidden .mobile-panel-fab-container {
                        pointer-events: auto; /* But allow clicks on the controls */
                    }
                    
                    .right.mobile-mode-half {
                        height: 50vh !important;
                        min-height: 200px;
                        max-height: 50vh;
                        overflow: hidden; /* Container doesn't scroll, content does */
                        display: flex;
                        flex-direction: column;
                    }
                    
                    .right.mobile-mode-full {
                        height: calc(100vh - 48px) !important;
                        min-height: calc(100vh - 48px);
                        max-height: calc(100vh - 48px);
                        overflow: hidden; /* Container doesn't scroll, content does */
                        display: flex;
                        flex-direction: column;
                    }
                    
                    /* Ensure panel content scrolls properly */
                    .right.mobile-mode-half .right-panel,
                    .right.mobile-mode-full .right-panel {
                        flex: 1;
                        overflow-y: auto !important;
                        -webkit-overflow-scrolling: touch; /* Smooth scrolling on iOS */
                        padding-bottom: 80px; /* Space for bottom controls */
                        min-height: 0; /* Required for flex scroll */
                    }
                }
            `}</style>
        </div>
    )
}

function DescriptionEditor({ value, onChange }: { value: string, onChange: (val: string) => void }) {
    const [cursorOffset, setCursorOffset] = useState(0)

    // Find the mermaid block that contains the cursor
    const findActiveMermaidBlock = (text: string, cursor: number) => {
        // Relaxed regex: allows optional newline before closing backticks
        const regex = /```mermaid\n([\s\S]*?)```/g
        let match
        while ((match = regex.exec(text)) !== null) {
            const start = match.index
            const end = start + match[0].length
            // If cursor is inside this block (or just after it), show this one
            if (cursor >= start && cursor <= end) {
                return match[1]
            }
        }
        // Fallback: if no cursor-active block, show the first one found (if any)
        const firstMatch = text.match(/```mermaid\n([\s\S]*?)```/)
        return firstMatch ? firstMatch[1] : ''
    }

    const activeMermaidCode = findActiveMermaidBlock(value, cursorOffset)

    return (
        <div className="form-group description-group">
            <label>Description</label>
            <div className="editor-wrapper">
                <Editor
                    value={value}
                    onValueChange={onChange}
                    highlight={code => highlight(code, languages.markdown, 'markdown')}
                    padding={10}
                    className="code-editor"
                    textareaClassName="code-editor-textarea"
                    onKeyDown={(e) => {
                        // Capture cursor position on key events
                        const target = e.target as HTMLTextAreaElement
                        setCursorOffset(target.selectionStart)
                    }}
                    onClick={(e) => {
                        // Capture cursor position on click
                        const target = e.target as HTMLTextAreaElement
                        setCursorOffset(target.selectionStart)
                    }}
                    style={{
                        fontFamily: '"Fira Code", "Fira Mono", monospace',
                        fontSize: 12,
                        backgroundColor: '#f8f9fa',
                        borderRadius: 4,
                        border: '1px solid #ddd',
                        minHeight: '100px'
                    }}
                />
            </div>
            {activeMermaidCode && (
                <div className="mermaid-preview-container">
                    <div className="mermaid-preview-header">
                        <span className="mermaid-status">
                            <div className="status-dot valid" />
                            Mermaid Preview
                        </span>
                    </div>
                    <MermaidDiagram code={activeMermaidCode} className="mermaid-render-area" />
                </div>
            )}
        </div>
    )
}

function NodeEditor({ node, onChange, doc }: { node: any, onChange: (id: string, patch: Partial<TGraphNode>) => void, doc: TGraphDoc }) {
    const allTypes = doc.configuration?.nodeTypes || []
    const typeDef = allTypes.find(t => t.type === node.data.kind)

    // Check if node has custom colors (not inherited from type)
    // Use customBgColor/customTextColor which are the raw values from node.data (before fallback)
    const hasCustomBg = node.data.customBgColor !== undefined
    const hasCustomText = node.data.customTextColor !== undefined
    const hasCustomColors = hasCustomBg || hasCustomText

    // Use effective colors (which include fallback to type definition)
    const bg = node.data.bgColor || typeDef?.style?.bgColor || '#ffffff'
    const tc = node.data.textColor || typeDef?.style?.textColor || '#111111'

    const resetToTypeDefaults = () => {
        onChange(node.id, {
            data: {
                ...node.data,
                bgColor: undefined,
                textColor: undefined
            } as any
        })
    }

    return (
        <div className="editor">
            <div className="form-group">
                <label>ID</label>
                <code>{node.id}</code>
            </div>

            <div className="form-group">
                <label>Type</label>
                <select
                    className="input-field"
                    value={node.data.kind}
                    onChange={e => {
                        const newType = e.target.value
                        onChange(node.id, {
                            type: newType as any,
                            data: {
                                ...node.data,
                                kind: newType,
                                // Reset overrides to inherit from new type
                                bgColor: undefined,
                                textColor: undefined
                            } as any
                        })
                    }}
                >
                    {allTypes.map(t => (
                        <option key={t.type} value={t.type}>{t.label}</option>
                    ))}
                </select>
            </div>

            <div className="form-group">
                <label>Label</label>
                <input
                    className="input-field"
                    value={node.data.label}
                    onChange={e => onChange(node.id, { label: e.target.value, data: { ...node.data, label: e.target.value } as any })}
                />
            </div>

            <DescriptionEditor
                value={(node.data as any).description ?? ''}
                onChange={val => onChange(node.id, { data: { ...node.data, description: val } as any })}
            />

            <div className="row color-row">
                <div className="col form-group">
                    <label>
                        Background
                        {hasCustomBg && <span className="custom-indicator" title="Custom color (overrides type)">✎</span>}
                    </label>
                    <DebouncedColorInput
                        value={bg}
                        onChange={val => onChange(node.id, { data: { ...node.data, bgColor: val } as any })}
                    />
                </div>
                <div className="col form-group">
                    <label>
                        Text Color
                        {hasCustomText && <span className="custom-indicator" title="Custom color (overrides type)">✎</span>}
                    </label>
                    <DebouncedColorInput
                        value={tc}
                        onChange={val => onChange(node.id, { data: { ...node.data, textColor: val } as any })}
                    />
                </div>
            </div>
            {hasCustomColors && (
                <button 
                    className="btn-reset-colors" 
                    onClick={resetToTypeDefaults}
                    title="Remove custom colors and inherit from type definition"
                >
                    Reset to Type Defaults
                </button>
            )}
            <style>{`
                .custom-indicator {
                    margin-left: 4px;
                    font-size: 10px;
                    color: var(--accent);
                    opacity: 0.8;
                }
                .btn-reset-colors {
                    width: 100%;
                    margin-top: 8px;
                    padding: 6px 12px;
                    font-size: 12px;
                    background: transparent;
                    border: 1px dashed var(--border);
                    border-radius: 4px;
                    color: var(--text-muted);
                    cursor: pointer;
                    transition: all 0.15s ease;
                }
                .btn-reset-colors:hover {
                    background: var(--panel);
                    border-style: solid;
                    color: var(--text);
                }
            `}</style>
        </div>
    )
}

function EdgeEditor({ edge, onChange }: { edge: any, onChange: (id: string, patch: Partial<TGraphEdge>) => void }) {
    const color = edge.style?.stroke || '#667085'
    const width = edge.style?.strokeWidth || 2
    const dashed = !!(edge.style && edge.style.strokeDasharray)

    return (
        <div className="editor edge-editor">
            <div className="form-group">
                <label>ID</label>
                <code>{edge.id}</code>
            </div>

            <div className="form-group">
                <label>Label</label>
                <input
                    className="input-field"
                    value={edge.label ?? ''}
                    onChange={ev => onChange(edge.id, { label: ev.target.value } as any)}
                    placeholder="Edge label..."
                />
            </div>

            <div className="row">
                <div className="col form-group">
                    <label>Color</label>
                    <div className="color-input-wrapper">
                        <input
                            type="color"
                            className="color-input"
                            value={color}
                            onChange={ev => onChange(edge.id, { style: { ...(edge.style || {}), color: ev.target.value } } as any)}
                        />
                    </div>
                </div>
                <div className="col form-group">
                    <label>Width</label>
                    <input
                        type="number"
                        min={1}
                        max={8}
                        className="input-field"
                        value={width}
                        onChange={ev => onChange(edge.id, { style: { ...(edge.style || {}), width: Number(ev.target.value) } } as any)}
                    />
                </div>
            </div>

            <label className="checkbox-label">
                <input
                    type="checkbox"
                    checked={dashed}
                    onChange={ev => onChange(edge.id, { style: { ...(edge.style || {}), dashed: ev.target.checked } } as any)}
                />
                Dashed Line
            </label>
            
            <style>{`
                .edge-editor .color-input-wrapper {
                    position: relative;
                }
                .edge-editor .color-input {
                    width: 100%;
                }
            `}</style>
        </div>
    )
}

function DebouncedColorInput({ value, onChange }: { value: string, onChange: (val: string) => void }) {
    const [local, setLocal] = useState(value)

    useEffect(() => {
        setLocal(value)
    }, [value])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newVal = e.target.value
        setLocal(newVal)
        onChange(newVal)
    }

    return (
        <input
            type="color"
            className="input-field color-input"
            value={local}
            onChange={handleChange}
        />
    )
}
