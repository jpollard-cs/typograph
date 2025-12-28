import { useState, useEffect, useRef, useId } from 'react'
import mermaid from 'mermaid'

type Props = {
    code: string
    className?: string
    onClick?: (e: React.MouseEvent) => void
}

// Initialize mermaid once at module load
mermaid.initialize({
    startOnLoad: false,
    suppressErrorRendering: true,
    securityLevel: 'loose',
    theme: 'default',
})

export function MermaidDiagram({ code, className, onClick }: Props) {
    const [svg, setSvg] = useState('')
    const [error, setError] = useState<string | null>(null)
    const containerRef = useRef<HTMLDivElement>(null)
    // Use React's useId for stable, unique IDs across renders
    const reactId = useId()
    const renderCountRef = useRef(0)

    useEffect(() => {
        let cancelled = false

        const render = async () => {
            if (!code.trim()) {
                setSvg('')
                setError(null)
                return
            }

            let processedCode = code.trim()

            // Basic cleanup: remove leading 'mermaid' keyword if present (common mistake in markdown blocks)
            if (processedCode.startsWith('mermaid')) {
                processedCode = processedCode.substring(7).trim()
            }

            // Auto-detect graph TD if not specified
            // Using multiline regex matching to ignore leading comments/whitespace issues
            if (!processedCode.match(/^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)/m)) {
                if (processedCode.includes('-->') || processedCode.includes('---')) {
                    processedCode = 'graph TD\n' + processedCode
                }
            }

            // Generate a truly unique ID using React's useId + render count + timestamp
            renderCountRef.current += 1
            const uniqueId = `mermaid-${reactId.replace(/:/g, '')}-${renderCountRef.current}-${Date.now()}`

            try {
                // Parse first to catch syntax errors before attempting render
                await mermaid.parse(processedCode)

                if (cancelled) return

                const { svg: renderedSvg } = await mermaid.render(uniqueId, processedCode)

                if (cancelled) return

                setSvg(renderedSvg)
                setError(null)
            } catch (e) {
                if (cancelled) return

                console.debug('Mermaid render failed', e)
                setError((e as Error).message)
                setSvg('')
            }
        }

        // Debounce the render to avoid rapid re-renders
        const timeoutId = setTimeout(render, 100)

        return () => {
            cancelled = true
            clearTimeout(timeoutId)
        }
    }, [code, reactId])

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
            ref={containerRef}
            className={`mermaid-rendered ${className || ''}`}
            dangerouslySetInnerHTML={{ __html: svg }}
            onClick={onClick}
        />
    )
}
