import { useState, useEffect, useRef } from 'react'
import mermaid from 'mermaid'

type Props = {
    code: string
    className?: string
    onClick?: (e: React.MouseEvent) => void
}

// Shared queue to prevent concurrent mermaid rendering issues
let renderQueue = Promise.resolve()

export function MermaidDiagram({ code, className, onClick }: Props) {
    const [svg, setSvg] = useState('')
    const [error, setError] = useState<string | null>(null)
    const mounted = useRef(true)

    useEffect(() => {
        mermaid.initialize({
            startOnLoad: false,
            suppressErrorRendering: true,
            securityLevel: 'loose',
        })
    }, [])

    useEffect(() => {
        mounted.current = true

        const render = () => {
            // Chain this render to the queue
            renderQueue = renderQueue.then(async () => {
                if (!mounted.current) return

                if (!code.trim()) {
                    setSvg('')
                    setError(null)
                    return
                }

                const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`
                let processedCode = code.trim()

                // Basic cleanup
                if (processedCode.startsWith('mermaid')) {
                    processedCode = processedCode.substring(7).trim()
                }

                // Auto-detect graph TD
                if (!processedCode.match(/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap)/)) {
                    if (processedCode.includes('-->') || processedCode.includes('---')) {
                        processedCode = 'graph TD\n' + processedCode
                    }
                }

                try {
                    await mermaid.parse(processedCode)
                    const { svg } = await mermaid.render(id, processedCode)
                    if (mounted.current) {
                        setSvg(svg)
                        setError(null)
                    }
                } catch (e) {
                    if (mounted.current) {
                        console.debug('Mermaid render failed', e)
                        setError((e as Error).message)
                        setSvg('')
                    }
                }
            }).catch(e => {
                console.error('Mermaid queue error', e)
            })
        }

        const timeoutId = setTimeout(render, 300)
        return () => {
            mounted.current = false
            clearTimeout(timeoutId)
        }
    }, [code])

    if (error) {
        return (
            <div className={`mermaid-error ${className || ''}`} onClick={onClick} style={{ fontSize: 11, color: '#d32f2f', padding: 4, background: '#ffebee', borderRadius: 4 }}>
                Syntax Error
            </div>
        )
    }

    if (!svg) {
        if (!code.trim()) return null
        return (
            <div className={`mermaid-loading ${className || ''}`} onClick={onClick} style={{ fontSize: 10, color: '#999', padding: 4 }}>
                Rendering...
            </div>
        )
    }

    return (
        <div
            className={`mermaid-rendered ${className || ''}`}
            dangerouslySetInnerHTML={{ __html: svg }}
            onClick={onClick}
        />
    )
}
