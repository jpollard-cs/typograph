import mermaid from 'mermaid'
import { useState, useEffect, useRef, useId, memo } from 'react'

import type { TMermaidTheme } from '../core/graphSchema'

type Props = {
  code: string
  className?: string
  onClick?: (e: React.MouseEvent) => void
  /** Mermaid theme to use for rendering */
  theme?: TMermaidTheme
  /** Custom theme variables for brand-aligned diagrams */
  themeVariables?: Record<string, string>
  /** Whether to enable Mermaid's dark mode logic */
  darkMode?: boolean
}

// Track the last initialized theme to avoid redundant re-initialization
let lastInitializedTheme: string | null = null
let lastInitializedVariables: string | null = null
let lastInitializedDarkMode: boolean | null = null

/**
 * MermaidDiagram component renders Mermaid diagrams with theme support
 * Supports all Mermaid diagram types and provides error handling
 *
 * NOTE: This component is memoized to prevent unnecessary re-renders that cause flickering
 */
export const MermaidDiagram = memo(function MermaidDiagram({
  code,
  className,
  onClick,
  theme = 'default',
  themeVariables,
  darkMode = false,
}: Props) {
  const [svg, setSvg] = useState('')
  const [error, setError] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  // Use React's useId for stable, unique IDs across renders
  const reactId = useId()
  const renderCountRef = useRef(0)
  // Track if this specific instance has rendered to avoid re-render flicker
  const hasRenderedRef = useRef(false)

  // Re-initialize mermaid when theme or themeVariables change
  // Only re-initialize if the theme actually changed (not just reference)
  useEffect(() => {
    const variablesKey = themeVariables ? JSON.stringify(themeVariables) : ''

    // Skip if already initialized with same values
    if (
      lastInitializedTheme === theme &&
      lastInitializedVariables === variablesKey &&
      lastInitializedDarkMode === darkMode
    ) {
      return
    }

    lastInitializedTheme = theme
    lastInitializedVariables = variablesKey
    lastInitializedDarkMode = darkMode

    console.debug('[MermaidDiagram] Initializing with:', {
      theme,
      darkMode,
      primaryColor: themeVariables?.primaryColor,
      actorBkg: themeVariables?.actorBkg,
    })

    mermaid.initialize({
      startOnLoad: false,
      suppressErrorRendering: true,
      securityLevel: 'strict',
      theme,
      themeVariables: themeVariables || {},
      darkMode,
    })
  }, [theme, themeVariables, darkMode])

  // Track the last rendered code to avoid re-rendering the same diagram
  const lastRenderedCodeRef = useRef<string>('')
  const lastRenderedThemeRef = useRef<string>('')
  const lastRenderedVariablesRef = useRef<string>('')
  const lastRenderedDarkModeRef = useRef<boolean | null>(null)

  useEffect(() => {
    let cancelled = false

    const render = async () => {
      if (!code.trim()) {
        setSvg('')
        setError(null)
        lastRenderedCodeRef.current = ''
        return
      }

      let processedCode = code.trim()

      // Basic cleanup: remove leading 'mermaid' keyword if present (common mistake in markdown blocks)
      if (processedCode.startsWith('mermaid')) {
        processedCode = processedCode.substring(7).trim()
      }

      // Auto-detect graph TD if not specified
      // Using multiline regex matching to ignore leading comments/whitespace issues
      if (
        !processedCode.match(
          /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|gantt|pie|gitGraph|journey|mindmap|quadrantChart|requirementDiagram|c4Context)/m
        )
      ) {
        if (processedCode.includes('-->') || processedCode.includes('---')) {
          processedCode = 'graph TD\n' + processedCode
        }
      }

      // Skip re-rendering if NO inputs have changed (code, theme, or variables)
      const variablesJson = JSON.stringify(themeVariables || {})
      if (
        processedCode === lastRenderedCodeRef.current &&
        theme === lastRenderedThemeRef.current &&
        variablesJson === lastRenderedVariablesRef.current &&
        darkMode === lastRenderedDarkModeRef.current &&
        svg &&
        !error
      ) {
        return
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

        lastRenderedCodeRef.current = processedCode
        lastRenderedThemeRef.current = theme
        lastRenderedVariablesRef.current = JSON.stringify(themeVariables || {})
        lastRenderedDarkModeRef.current = darkMode
        setSvg(renderedSvg)
        setError(null)
        hasRenderedRef.current = true
      } catch (e) {
        if (cancelled) return

        console.debug('Mermaid render failed', e)
        setError((e as Error).message)
        setSvg('')
        lastRenderedCodeRef.current = ''
      }
    }

    // Debounce the render to avoid rapid re-renders
    // Use shorter debounce if we already have a render (user is typing)
    const debounceMs = hasRenderedRef.current ? 200 : 100
    const timeoutId = setTimeout(() => {
      void render()
    }, debounceMs)

    return () => {
      cancelled = true
      clearTimeout(timeoutId)
    }
  }, [code, reactId, theme, themeVariables, darkMode, svg, error])

  if (error) {
    return (
      <div
        className={`mermaid-error ${className || ''}`}
        onClick={onClick}
        style={{
          fontSize: 11,
          color: '#d32f2f',
          padding: 4,
          background: '#ffebee',
          borderRadius: 4,
        }}
      >
        Syntax Error
      </div>
    )
  }

  if (!svg) {
    if (!code.trim()) return null
    return (
      <div
        className={`mermaid-loading ${className || ''}`}
        onClick={onClick}
        style={{ fontSize: 10, color: '#999', padding: 4 }}
      >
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
})
