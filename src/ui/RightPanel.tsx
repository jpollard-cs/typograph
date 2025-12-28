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

type Props = {
    doc: TGraphDoc
    onTitleChange: (title: string) => void
    nodes: any[]
    edges: any[]
    onNodeChange: (id: string, patch: Partial<TGraphNode>) => void
    onEdgeChange: (id: string, patch: Partial<TGraphEdge>) => void
    onAddType: (t: any) => void
    onDeleteType: (typeId: string) => void
}

export function RightPanel({ doc, onTitleChange, nodes, edges, onNodeChange, onEdgeChange, onAddType, onDeleteType }: Props) {
    const selectedNode = nodes.find(n => n.selected)
    const selectedEdge = edges.find(e => e.selected)
    const [showTypeManager, setShowTypeManager] = useState(false)
    const [width, setWidth] = useState(340)
    const [isResizing, setIsResizing] = useState(false)

    const startResizing = useCallback((mouseDownEvent: React.MouseEvent) => {
        setIsResizing(true)
    }, [])

    const stopResizing = useCallback(() => {
        setIsResizing(false)
    }, [])

    const resize = useCallback((mouseMoveEvent: MouseEvent) => {
        if (isResizing) {
            const newWidth = window.innerWidth - mouseMoveEvent.clientX
            if (newWidth > 250 && newWidth < 800) {
                setWidth(newWidth)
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

    const [isCollapsed, setIsCollapsed] = useState(false)

    // Auto-expand on small screens for better mobile UX
    useEffect(() => {
        if (window.innerWidth < 768) {
            setIsCollapsed(false)
        }
    }, [])

    return (
        <div className={`right ${isCollapsed ? 'collapsed' : ''}`} style={{ width: isCollapsed ? 'auto' : width }}>
            {!isCollapsed && (
                <div
                    className={`resize-handle ${isResizing ? 'resizing' : ''}`}
                    onMouseDown={startResizing}
                />
            )}

            <button
                className="panel-toggle"
                onClick={() => setIsCollapsed(!isCollapsed)}
                title={isCollapsed ? "Show Panel" : "Hide Panel"}
            >
                {isCollapsed ? 'Panel' : '×'}
            </button>

            {!isCollapsed && (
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
                .panel-toggle {
                    position: absolute;
                    left: 0;
                    top: 50%;
                    transform: translateX(-50%) translateY(-50%);
                    width: 24px;
                    height: 48px;
                    background: #fff;
                    border: 1px solid #ddd;
                    border-radius: 4px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 10px;
                    color: #666;
                    z-index: 102;
                    box-shadow: 0 1px 4px rgba(0,0,0,0.1);
                }
                .right.collapsed {
                    width: 0 !important;
                    min-width: 0 !important;
                    border-left: 1px solid #ddd;
                    overflow: visible !important;
                }
                .right.collapsed .panel-toggle {
                    transform: translateX(-100%) translateY(-50%);
                    border-radius: 4px 0 0 4px;
                    border-right: none;
                }
                
                @media (max-width: 768px) {
                    .right:not(.collapsed) {
                        position: fixed;
                        left: 0;
                        top: var(--top-menu-height);
                        right: 0;
                        bottom: 0;
                        width: 100vw;
                        height: calc(100vh - var(--top-menu-height));
                        z-index: 1000;
                        max-width: 100vw;
                    }
                    .panel-toggle {
                        position: fixed;
                        top: auto; 
                        bottom: 20px;
                        left: 50%;
                        transform: translateX(-50%);
                        width: auto;
                        min-width: var(--touch-target-min);
                        height: var(--touch-target-min);
                        padding: 0 16px;
                        border-radius: calc(var(--touch-target-min) / 2);
                        border: 2px solid #16a34a;
                        box-shadow: 0 4px 12px rgba(0,0,0,0.25);
                        background: #fff;
                        z-index: 5000; /* Ensure it's above everything */
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-weight: bold;
                        font-size: 15px;
                        color: #16a34a;
                    }
                    .panel-toggle:hover {
                        background: #f0fdf4;
                        transform: translateX(-50%) scale(1.05);
                    }
                    .right.collapsed .panel-toggle {
                        /* Same position when collapsed, just different icon/state handled by React */
                        transform: translateX(-50%);
                        bottom: 20px;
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

    // Use local override or fall back to type definition
    const bg = node.data.bgColor || typeDef?.style?.bgColor || '#ffffff'
    const tc = node.data.textColor || typeDef?.style?.textColor || '#111111'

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

            <div className="row">
                <div className="col form-group">
                    <label>Background</label>
                    <DebouncedColorInput
                        value={bg}
                        onChange={val => onChange(node.id, { data: { ...node.data, bgColor: val } as any })}
                    />
                </div>
                <div className="col form-group">
                    <label>Text Color</label>
                    <DebouncedColorInput
                        value={tc}
                        onChange={val => onChange(node.id, { data: { ...node.data, textColor: val } as any })}
                    />
                </div>
            </div>
        </div>
    )
}

function EdgeEditor({ edge, onChange }: { edge: any, onChange: (id: string, patch: Partial<TGraphEdge>) => void }) {
    const color = edge.style?.stroke || '#667085'
    const width = edge.style?.strokeWidth || 2
    const dashed = !!(edge.style && edge.style.strokeDasharray)

    return (
        <div className="editor">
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
                    <input
                        type="color"
                        className="input-field color-input"
                        value={color}
                        onChange={ev => onChange(edge.id, { style: { ...(edge.style || {}), color: ev.target.value } } as any)}
                    />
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

            <div className="form-group">
                <label className="checkbox-label">
                    <input
                        type="checkbox"
                        checked={dashed}
                        onChange={ev => onChange(edge.id, { style: { ...(edge.style || {}), dashed: ev.target.checked } } as any)}
                    />
                    Dashed Line
                </label>
            </div>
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
