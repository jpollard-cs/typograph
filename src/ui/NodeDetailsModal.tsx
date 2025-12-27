import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MermaidDiagram } from './MermaidDiagram'

type Props = {
    content: string
    title: string
    onClose: () => void
}

export function NodeDetailsModal({ content, title, onClose }: Props) {
    const [isMaximized, setIsMaximized] = useState(false)

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                className={`modal-content ${isMaximized ? 'maximized' : ''}`}
                onClick={e => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2>{title}</h2>
                    <div className="modal-actions">
                        <button
                            className="icon-btn"
                            onClick={() => setIsMaximized(!isMaximized)}
                            title={isMaximized ? "Restore" : "Maximize"}
                        >
                            <i className={`fa-solid ${isMaximized ? 'fa-compress' : 'fa-expand'}`} />
                        </button>
                        <button className="icon-btn" onClick={onClose} title="Close">
                            <i className="fa-solid fa-xmark" />
                        </button>
                    </div>
                </div>
                <div className="modal-body markdown-body">
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                            code({ node, inline, className, children, ...props }: any) {
                                const match = /language-(\w+)/.exec(className || '')
                                const isMermaid = match && match[1] === 'mermaid'

                                if (!inline && isMermaid) {
                                    return <MermaidDiagram code={String(children).replace(/\n$/, '')} />
                                }

                                return (
                                    <code className={className} {...props}>
                                        {children}
                                    </code>
                                )
                            }
                        }}
                    >
                        {content}
                    </ReactMarkdown>
                </div>
            </div>
        </div>
    )
}
