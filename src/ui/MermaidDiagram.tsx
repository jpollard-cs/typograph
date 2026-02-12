import mermaid from 'mermaid'
import { useState, useEffect, useRef, useId, memo, useCallback } from 'react'
import { createPortal } from 'react-dom'

import { buildMermaidErrorDiagnostic } from './utils/mermaidErrorDiagnostics'

import type { TMermaidTheme } from '../core/graphSchema'
import type { MermaidErrorDiagnostic } from './utils/mermaidErrorDiagnostics'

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
  /** Emits parsed Mermaid diagnostics for parent-level UX (line jump, highlighting, etc.) */
  onErrorChange?: (diagnostic: MermaidErrorDiagnostic | null) => void
  /** Show or hide the fullscreen popout entry point */
  allowFullscreen?: boolean
  /** Height behavior for the render viewport */
  fitMode?: 'adaptive' | 'fill'
}

type MermaidViewTransform = {
  scale: number
  x: number
  y: number
}

type MermaidSvgDimensions = {
  width: number
  height: number
  aspect: number
}

const DEFAULT_TRANSFORM: MermaidViewTransform = {
  scale: 1,
  x: 0,
  y: 0,
}
const MIN_ZOOM = 0.2
const MAX_ZOOM = 8
const ZOOM_STEP = 0.25
const VIEWPORT_HORIZONTAL_PADDING = 28

function parseSvgDimension(value: string | undefined): number | null {
  if (!value) return null
  if (value.includes('%')) return null
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return parsed
}

function extractSvgDimensions(svgMarkup: string): MermaidSvgDimensions | null {
  const viewBoxMatch = svgMarkup.match(/\bviewBox=["']([^"']+)["']/i)
  if (viewBoxMatch) {
    const values = viewBoxMatch[1].trim().split(/[\s,]+/)
    if (values.length === 4) {
      const width = Number.parseFloat(values[2])
      const height = Number.parseFloat(values[3])
      if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
        return { width, height, aspect: width / height }
      }
    }
  }

  const widthMatch = svgMarkup.match(/\bwidth=["']([^"']+)["']/i)
  const heightMatch = svgMarkup.match(/\bheight=["']([^"']+)["']/i)
  const width = parseSvgDimension(widthMatch?.[1])
  const height = parseSvgDimension(heightMatch?.[1])
  if (width && height) {
    return { width, height, aspect: width / height }
  }

  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function computeAdaptiveViewportHeight(
  dimensions: MermaidSvgDimensions,
  viewportWidth: number
): number {
  const safeWidth = Math.max(220, viewportWidth - VIEWPORT_HORIZONTAL_PADDING)
  const renderedHeight = safeWidth / Math.max(dimensions.aspect, 0.01)
  const isUltraWide = dimensions.aspect >= 4
  const isVeryWide = dimensions.aspect >= 2.4

  const minHeight = isUltraWide ? 170 : isVeryWide ? 210 : 250
  const maxHeight = isUltraWide ? 360 : isVeryWide ? 460 : 640
  const padding = isUltraWide ? 20 : isVeryWide ? 30 : 42

  return Math.round(clamp(renderedHeight + padding, minHeight, maxHeight))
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
  onErrorChange,
  allowFullscreen = true,
  fitMode = 'adaptive',
}: Props) {
  const [svg, setSvg] = useState('')
  const [diagnostic, setDiagnostic] = useState<MermaidErrorDiagnostic | null>(null)
  const [svgDimensions, setSvgDimensions] = useState<MermaidSvgDimensions | null>(null)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)
  const [viewTransform, setViewTransform] = useState<MermaidViewTransform>(DEFAULT_TRANSFORM)
  const [isZoomUnlocked, setIsZoomUnlocked] = useState(false)
  const [zoomDraft, setZoomDraft] = useState('100')
  const [isEditingZoom, setIsEditingZoom] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const [fullscreenSnapshot, setFullscreenSnapshot] = useState<{
    code: string
    theme: TMermaidTheme
    themeVariables?: Record<string, string>
    darkMode: boolean
  } | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const zoomInputRef = useRef<HTMLInputElement | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    clientX: number
    clientY: number
    moved: boolean
  } | null>(null)
  // Use React's useId for stable, unique IDs across renders
  const reactId = useId()
  const renderCountRef = useRef(0)
  // Track if this specific instance has rendered to avoid re-render flicker
  const hasRenderedRef = useRef(false)

  // Re-initialize mermaid when theme or themeVariables change
  // Only re-initialize if the theme actually changed (not just reference)
  const themeVariablesKey = themeVariables ? JSON.stringify(themeVariables) : ''

  useEffect(() => {
    // Skip if already initialized with same values
    if (
      lastInitializedTheme === theme &&
      lastInitializedVariables === themeVariablesKey &&
      lastInitializedDarkMode === darkMode
    ) {
      return
    }

    lastInitializedTheme = theme
    lastInitializedVariables = themeVariablesKey
    lastInitializedDarkMode = darkMode

    mermaid.initialize({
      startOnLoad: false,
      suppressErrorRendering: true,
      securityLevel: 'strict',
      theme,
      themeVariables: themeVariables || {},
      darkMode,
    })
  }, [theme, themeVariables, darkMode, themeVariablesKey])

  // Track the last rendered code to avoid re-rendering the same diagram
  const lastRenderedCodeRef = useRef<string>('')
  const lastRenderedThemeRef = useRef<string>('')
  const lastRenderedVariablesRef = useRef<string>('')
  const lastRenderedDarkModeRef = useRef<boolean | null>(null)

  const clampScale = useCallback((value: number) => {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))
  }, [])

  const adjustScale = useCallback(
    (
      delta: number,
      anchor?: {
        clientX: number
        clientY: number
        viewport: HTMLDivElement
      }
    ) => {
      setViewTransform((previous) => {
        const nextScale = clampScale(previous.scale + delta)
        if (nextScale === previous.scale) return previous
        const shouldRecenter = nextScale <= DEFAULT_TRANSFORM.scale + 0.001

        if (!anchor) {
          if (shouldRecenter) {
            return {
              ...DEFAULT_TRANSFORM,
              scale: nextScale,
            }
          }
          return {
            ...previous,
            scale: nextScale,
          }
        }

        const rect = anchor.viewport.getBoundingClientRect()
        const centerX = rect.width / 2
        const centerY = rect.height / 2
        const pointerX = anchor.clientX - rect.left
        const pointerY = anchor.clientY - rect.top
        const worldX = (pointerX - centerX - previous.x) / previous.scale
        const worldY = (pointerY - centerY - previous.y) / previous.scale

        const nextTransform = {
          scale: nextScale,
          x: pointerX - centerX - worldX * nextScale,
          y: pointerY - centerY - worldY * nextScale,
        }

        if (shouldRecenter) {
          return {
            ...nextTransform,
            x: DEFAULT_TRANSFORM.x,
            y: DEFAULT_TRANSFORM.y,
          }
        }

        return nextTransform
      })
    },
    [clampScale]
  )

  const resetView = useCallback(() => {
    setViewTransform(DEFAULT_TRANSFORM)
  }, [])

  useEffect(() => {
    setIsZoomUnlocked(false)
    setIsEditingZoom(false)
    resetView()
  }, [code, darkMode, resetView, theme, themeVariablesKey])

  useEffect(() => {
    if (!isEditingZoom) {
      setZoomDraft(String(Math.round(viewTransform.scale * 100)))
    }
  }, [isEditingZoom, viewTransform.scale])

  const isFullscreenOpen = Boolean(fullscreenSnapshot)
  const hasFullscreenSnapshotDrift =
    Boolean(fullscreenSnapshot) &&
    (fullscreenSnapshot?.code !== code ||
      fullscreenSnapshot?.theme !== theme ||
      fullscreenSnapshot?.darkMode !== darkMode ||
      JSON.stringify(fullscreenSnapshot?.themeVariables || {}) !== themeVariablesKey)

  const openFullscreen = useCallback(() => {
    setFullscreenSnapshot({
      code,
      theme,
      themeVariables: themeVariables ? { ...themeVariables } : undefined,
      darkMode,
    })
  }, [code, darkMode, theme, themeVariables])

  const refreshFullscreenSnapshot = useCallback(() => {
    setFullscreenSnapshot((previous) => {
      if (!previous) return previous
      return {
        code,
        theme,
        themeVariables: themeVariables ? { ...themeVariables } : undefined,
        darkMode,
      }
    })
  }, [code, darkMode, theme, themeVariables])

  const closeFullscreen = useCallback(() => {
    setFullscreenSnapshot(null)
  }, [])

  useEffect(() => {
    if (!isFullscreenOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeFullscreen()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeFullscreen, isFullscreenOpen])

  useEffect(() => {
    if (!isFullscreenOpen || typeof document === 'undefined') return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isFullscreenOpen])

  const recalculateViewportHeight = useCallback(() => {
    if (fitMode === 'fill') {
      setViewportHeight(null)
      return
    }
    if (!svgDimensions) {
      setViewportHeight(null)
      return
    }
    const viewportWidth = viewportRef.current?.clientWidth ?? svgDimensions.width
    const nextHeight = computeAdaptiveViewportHeight(svgDimensions, viewportWidth)
    setViewportHeight((previous) => (previous === nextHeight ? previous : nextHeight))
  }, [fitMode, svgDimensions])

  useEffect(() => {
    recalculateViewportHeight()
  }, [recalculateViewportHeight])

  useEffect(() => {
    if (!svgDimensions || !viewportRef.current || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => {
      recalculateViewportHeight()
    })
    observer.observe(viewportRef.current)
    return () => observer.disconnect()
  }, [recalculateViewportHeight, svgDimensions])

  useEffect(() => {
    if (!isEditingZoom) return

    const frame = requestAnimationFrame(() => {
      zoomInputRef.current?.focus()
      zoomInputRef.current?.select()
    })

    return () => cancelAnimationFrame(frame)
  }, [isEditingZoom])

  const commitZoomDraft = useCallback(
    (rawValue?: string) => {
      setIsEditingZoom(false)
      const valueToCommit = rawValue ?? zoomDraft
      const parsed = Number.parseFloat(valueToCommit)
      if (!Number.isFinite(parsed)) {
        setZoomDraft(String(Math.round(viewTransform.scale * 100)))
        return
      }

      const clampedScale = clampScale(parsed / 100)
      setViewTransform((previous) => ({
        ...previous,
        scale: clampedScale,
        ...(clampedScale <= DEFAULT_TRANSFORM.scale + 0.001
          ? { x: DEFAULT_TRANSFORM.x, y: DEFAULT_TRANSFORM.y }
          : {}),
      }))
    },
    [clampScale, viewTransform.scale, zoomDraft]
  )

  const cancelZoomEdit = useCallback(() => {
    setIsEditingZoom(false)
    setZoomDraft(String(Math.round(viewTransform.scale * 100)))
  }, [viewTransform.scale])

  useEffect(() => {
    return () => {
      onErrorChange?.(null)
    }
  }, [onErrorChange])

  useEffect(() => {
    let cancelled = false

    const render = async () => {
      if (!code.trim()) {
        setSvg('')
        setSvgDimensions(null)
        setViewportHeight(null)
        setDiagnostic(null)
        onErrorChange?.(null)
        lastRenderedCodeRef.current = ''
        resetView()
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
      const variablesJson = themeVariablesKey
      if (
        processedCode === lastRenderedCodeRef.current &&
        theme === lastRenderedThemeRef.current &&
        variablesJson === lastRenderedVariablesRef.current &&
        darkMode === lastRenderedDarkModeRef.current &&
        svg &&
        !diagnostic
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

        const shouldResetView =
          processedCode !== lastRenderedCodeRef.current ||
          theme !== lastRenderedThemeRef.current ||
          themeVariablesKey !== lastRenderedVariablesRef.current ||
          darkMode !== lastRenderedDarkModeRef.current

        lastRenderedCodeRef.current = processedCode
        lastRenderedThemeRef.current = theme
        lastRenderedVariablesRef.current = themeVariablesKey
        lastRenderedDarkModeRef.current = darkMode
        setSvg(renderedSvg)
        setSvgDimensions(extractSvgDimensions(renderedSvg))
        if (shouldResetView) {
          resetView()
        }
        setDiagnostic(null)
        onErrorChange?.(null)
        hasRenderedRef.current = true
      } catch (e) {
        if (cancelled) return

        const nextDiagnostic = buildMermaidErrorDiagnostic(e, processedCode)
        console.debug('Mermaid render failed', nextDiagnostic)
        setDiagnostic(nextDiagnostic)
        onErrorChange?.(nextDiagnostic)
        setSvg('')
        setSvgDimensions(null)
        setViewportHeight(null)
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
  }, [
    code,
    reactId,
    theme,
    themeVariables,
    darkMode,
    svg,
    diagnostic,
    onErrorChange,
    resetView,
    themeVariablesKey,
  ])

  const isZoomed = viewTransform.scale > 1.001

  const handleViewportWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (!svg || !isZoomUnlocked) return
      event.preventDefault()
      event.stopPropagation()
      adjustScale(event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP, {
        clientX: event.clientX,
        clientY: event.clientY,
        viewport: event.currentTarget,
      })
    },
    [adjustScale, isZoomUnlocked, svg]
  )

  const handleViewportPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isZoomUnlocked || !isZoomed || event.button !== 0) return
      event.preventDefault()
      event.stopPropagation()
      dragStateRef.current = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        moved: false,
      }
      setIsPanning(true)
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId)
      } catch {
        // Ignore capture failures in unsupported environments.
      }
    },
    [isZoomUnlocked, isZoomed]
  )

  const handleViewportPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()

    const dx = event.clientX - drag.clientX
    const dy = event.clientY - drag.clientY
    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
      drag.moved = true
      setViewTransform((previous) => ({
        ...previous,
        x: previous.x + dx,
        y: previous.y + dy,
      }))
      drag.clientX = event.clientX
      drag.clientY = event.clientY
    }
  }, [])

  const handleViewportPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    dragStateRef.current = null
    setIsPanning(false)
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore capture release failures in unsupported environments.
    }
  }, [])

  const handleViewportPointerCancel = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragStateRef.current = null
    setIsPanning(false)
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
    } catch {
      // Ignore capture release failures in unsupported environments.
    }
  }, [])

  const handleContainerClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (isPanning || dragStateRef.current?.moved) {
        dragStateRef.current = null
        event.stopPropagation()
        return
      }
      onClick?.(event)
    },
    [isPanning, onClick]
  )

  const handleZoomLockToggle = useCallback(() => {
    if (isZoomUnlocked) {
      setIsZoomUnlocked(false)
      setIsEditingZoom(false)
      resetView()
      return
    }
    setIsZoomUnlocked(true)
  }, [isZoomUnlocked, resetView])

  if (diagnostic) {
    return (
      <div className={`mermaid-error ${className || ''}`} onClick={onClick}>
        <div className="mermaid-error-title">{diagnostic.title}</div>
        <div className="mermaid-error-message">{diagnostic.message}</div>
        {(diagnostic.line || diagnostic.column) && (
          <div className="mermaid-error-location">
            {`Line ${diagnostic.line ?? '?'}${diagnostic.column ? `, column ${diagnostic.column}` : ''}`}
          </div>
        )}
        {diagnostic.hint && <div className="mermaid-error-hint">{diagnostic.hint}</div>}
        {diagnostic.sourceExcerpt && (
          <pre className="mermaid-error-context">{diagnostic.sourceExcerpt}</pre>
        )}
        <details className="mermaid-error-details">
          <summary>Parser details</summary>
          <pre>{diagnostic.rawMessage}</pre>
        </details>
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

  const diagramContent = (
    <div
      className={`mermaid-rendered ${className || ''} ${isZoomed ? 'is-zoomed' : ''} ${isPanning ? 'is-panning' : ''} ${isZoomUnlocked ? 'is-zoom-unlocked' : 'is-zoom-locked'}`}
      onClick={handleContainerClick}
    >
      <div
        className="mermaid-zoom-controls"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {allowFullscreen && (
          <button
            type="button"
            className="mermaid-zoom-btn mermaid-fullscreen-btn"
            onClick={openFullscreen}
            aria-label="Open mermaid fullscreen preview"
            title="Open fullscreen preview"
          >
            <i className="fa-solid fa-expand" />
          </button>
        )}
        <button
          type="button"
          className={`mermaid-zoom-lock-btn ${isZoomUnlocked ? 'is-unlocked' : 'is-locked'}`}
          onClick={handleZoomLockToggle}
          aria-label={
            isZoomUnlocked ? 'Lock mermaid zoom controls' : 'Unlock mermaid zoom controls'
          }
          title={isZoomUnlocked ? 'Lock zoom interactions' : 'Unlock zoom interactions'}
          aria-pressed={isZoomUnlocked}
        >
          <i className={`fa-solid ${isZoomUnlocked ? 'fa-lock-open' : 'fa-lock'}`} />
          <span>{isZoomUnlocked ? 'Zoom unlocked' : 'Zoom locked'}</span>
        </button>

        {isZoomUnlocked && (
          <>
            <button
              type="button"
              className="mermaid-zoom-btn"
              onClick={() => {
                if (isEditingZoom) cancelZoomEdit()
                adjustScale(-ZOOM_STEP)
              }}
              disabled={viewTransform.scale <= MIN_ZOOM + 0.001}
              aria-label="Zoom out mermaid diagram"
              title="Zoom out"
            >
              <i className="fa-solid fa-minus" />
            </button>
            <div className={`mermaid-zoom-value ${isEditingZoom ? 'is-editing' : ''}`}>
              <button
                type="button"
                className="mermaid-zoom-value-btn"
                aria-label="Edit mermaid zoom percentage"
                title="Click to edit zoom percentage"
                tabIndex={isEditingZoom ? -1 : 0}
                aria-hidden={isEditingZoom}
                onClick={() => setIsEditingZoom(true)}
              >
                {`${Math.round(viewTransform.scale * 100)}%`}
              </button>
              <label className="sr-only" htmlFor={`${reactId}-mermaid-zoom`}>
                Mermaid zoom percentage
              </label>
              <input
                ref={zoomInputRef}
                id={`${reactId}-mermaid-zoom`}
                type="number"
                inputMode="numeric"
                className="mermaid-zoom-inline-input"
                min={Math.round(MIN_ZOOM * 100)}
                max={Math.round(MAX_ZOOM * 100)}
                step={25}
                value={zoomDraft}
                disabled={!isEditingZoom}
                tabIndex={isEditingZoom ? 0 : -1}
                aria-hidden={!isEditingZoom}
                aria-label="Mermaid zoom percentage"
                title="Set zoom percentage"
                onChange={(event) => setZoomDraft(event.target.value)}
                onBlur={(event) => commitZoomDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.blur()
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    cancelZoomEdit()
                  }
                }}
              />
            </div>
            <button
              type="button"
              className="mermaid-zoom-btn"
              onClick={() => {
                if (isEditingZoom) cancelZoomEdit()
                adjustScale(ZOOM_STEP)
              }}
              disabled={viewTransform.scale >= MAX_ZOOM - 0.001}
              aria-label="Zoom in mermaid diagram"
              title="Zoom in"
            >
              <i className="fa-solid fa-plus" />
            </button>
          </>
        )}
      </div>

      <div
        ref={viewportRef}
        className="mermaid-viewport"
        style={
          fitMode === 'fill'
            ? { height: '100%' }
            : viewportHeight
              ? { height: `${viewportHeight}px` }
              : undefined
        }
        onWheel={handleViewportWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerCancel}
      >
        <div
          className="mermaid-canvas"
          style={{
            transform: `translate(${viewTransform.x}px, ${viewTransform.y}px) scale(${viewTransform.scale})`,
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
    </div>
  )

  return (
    <>
      {diagramContent}
      {allowFullscreen &&
        fullscreenSnapshot &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="mermaid-fullscreen-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Mermaid fullscreen preview"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeFullscreen()
              }
            }}
          >
            <div className="mermaid-fullscreen-modal">
              <div className="mermaid-fullscreen-header">
                <div className="mermaid-fullscreen-title-wrap">
                  <strong className="mermaid-fullscreen-title">Mermaid Preview</strong>
                  <span className="mermaid-fullscreen-subtitle">
                    Snapshot is frozen while this view is open.
                  </span>
                </div>
                <div className="mermaid-fullscreen-actions">
                  <button
                    type="button"
                    className="mermaid-fullscreen-action-btn"
                    onClick={refreshFullscreenSnapshot}
                    disabled={!hasFullscreenSnapshotDrift}
                    title="Refresh snapshot from latest editor content"
                  >
                    Refresh Snapshot
                  </button>
                  <button
                    type="button"
                    className="mermaid-fullscreen-action-btn"
                    onClick={closeFullscreen}
                    title="Close fullscreen preview"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="mermaid-fullscreen-body">
                <MermaidDiagram
                  code={fullscreenSnapshot.code}
                  theme={fullscreenSnapshot.theme}
                  themeVariables={fullscreenSnapshot.themeVariables}
                  darkMode={fullscreenSnapshot.darkMode}
                  allowFullscreen={false}
                  fitMode="fill"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
})
