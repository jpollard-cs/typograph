import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MermaidDiagram } from './MermaidDiagram'

type Props = {
    content: string
    title: string
    onClose: () => void
}

const MARKDOWN_COMPONENTS = {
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
                            {isMaximized ? '⊡' : '⊞'}
                        </button>
                        <button className="icon-btn close-btn" onClick={onClose} title="Close">
                            ×
                        </button>
                    </div>
                </div>
                <div className="modal-body markdown-body">
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={MARKDOWN_COMPONENTS}
                    >
                        {content}
                    </ReactMarkdown>
                </div>
            </div>
        </div>
    )
}
