import { useState, useRef, useEffect, useCallback, useMemo, useDeferredValue } from 'react'
import ReactMarkdown from 'react-markdown'
import Editor from 'react-simple-code-editor'
import remarkGfm from 'remark-gfm'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import {
  annotateMarkdownSourceLines,
  clampDescriptionPanelHeight,
  DEFAULT_DESCRIPTION_HEIGHT,
  getCursorLineNumber,
  getDescriptionPanelMaxHeight,
  getLineOffsetRange,
  isRawMermaidMarkdown,
  MIN_DESCRIPTION_HEIGHT,
  parseSourceLineValue,
  PREVIEW_FOCUS_BOTTOM_GUTTER,
  PREVIEW_FOCUS_TOP_GUTTER,
  PREVIEW_FOCUS_VIEWPORT_FIT_RATIO,
  replaceCodeBlockBySourceLines,
  resolveAbsoluteLineFromFencedBlock,
  RESIZE_HEIGHT_STEP,
  SYNC_MODE_HYSTERESIS_MS,
} from './descriptionEditor/shared'
import { pluginRegistry } from '../../../core/plugins/registry'
import { resolveMermaidAppearanceConfig } from '../../../core/themeUtils'
import { MermaidDiagram } from '../../MermaidDiagram'
import {
  createMarkdownEnhancementComponents,
  preprocessMarkdownExtensions,
} from '../../utils/markdownEnhancements'
import Prism from '../../utils/prism-setup'

import type { MermaidBlock, PreviewSyncMode } from './descriptionEditor/shared'
import type { TGraphDoc } from '../../../core/graphSchema'
import type { MermaidErrorDiagnostic } from '../../utils/mermaidErrorDiagnostics'
import type {
  ComponentProps,
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  TouchEvent as ReactTouchEvent,
} from 'react'

export interface DescriptionEditorProps {
  value: string
  onChange: (value: string) => void
  doc: TGraphDoc
  onOpenDetails?: () => void
  previewMode?: boolean
  previewEditorSide?: 'left' | 'right'
  previewFocusMode?: boolean
  height?: number
  onHeightChange?: (height: number) => void
}

// Export constant for testing
export const DEBOUNCE_DELAY = INPUT_DEBOUNCE_DELAY
export { DEFAULT_DESCRIPTION_HEIGHT, MIN_DESCRIPTION_HEIGHT }

const LARGE_DOC_HIGHLIGHT_CHAR_THRESHOLD = 20_000
const LARGE_DOC_HIGHLIGHT_LINE_THRESHOLD = 500
const LARGE_DOC_PLAIN_TEXT_CHAR_THRESHOLD = 50_000
const LARGE_DOC_PLAIN_TEXT_LINE_THRESHOLD = 1_500
const PREVIEW_RENDER_DEBOUNCE_MS = 120
const PREVIEW_RENDER_HEAVY_DOC_DEBOUNCE_MS = 280
const PREVIEW_LIVE_FAST_PATH_CHAR_THRESHOLD = 12_000
const PREVIEW_LIVE_FAST_PATH_LINE_THRESHOLD = 350
const PREVIEW_LIVE_FAST_PATH_TOC_LINE_THRESHOLD = 180
const PREVIEW_TYPING_IDLE_MS = 650

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function exceedsLineThreshold(content: string, maxLines: number): boolean {
  let lines = 1
  for (let index = 0; index < content.length; index += 1) {
    if (content.charCodeAt(index) !== 10) continue
    lines += 1
    if (lines > maxLines) return true
  }
  return false
}

function countLines(content: string): number {
  let lines = 1
  for (let index = 0; index < content.length; index += 1) {
    if (content.charCodeAt(index) === 10) lines += 1
  }
  return lines
}

/**
 * Markdown editor with live Mermaid diagram preview
 */
export function DescriptionEditor({
  value,
  onChange,
  doc,
  onOpenDetails,
  previewMode = false,
  previewEditorSide = 'left',
  previewFocusMode = false,
  height,
  onHeightChange,
}: DescriptionEditorProps) {
  // Use local state to prevent cursor jumping - only sync from props when not editing
  const [localValue, setLocalValue] = useState(value)
  const [isEditing, setIsEditing] = useState(false)
  const [isEditorFocused, setIsEditorFocused] = useState(false)
  const [isTypingInEditor, setIsTypingInEditor] = useState(false)
  const [cursorOffset, setCursorOffset] = useState(0)
  const [panelHeight, setPanelHeight] = useState(() =>
    clampDescriptionPanelHeight(height ?? DEFAULT_DESCRIPTION_HEIGHT)
  )
  const [isResizing, setIsResizing] = useState(false)
  const timeoutRef = useRef<NodeJS.Timeout | null>(null)
  const typingIdleTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const editorWrapperRef = useRef<HTMLDivElement | null>(null)
  const livePreviewRef = useRef<HTMLDivElement | null>(null)
  const splitPaneRef = useRef<HTMLDivElement | null>(null)
  const resizeStartRef = useRef<{ pointerY: number; height: number } | null>(null)
  const activeResizePointerIdRef = useRef<number | null>(null)
  const resizePendingHeightRef = useRef(panelHeight)
  const syncModeRef = useRef<PreviewSyncMode>('scroll')
  const lastSyncIntentAtRef = useRef(0)
  const syncAnimationFrameRef = useRef<number | null>(null)
  const editorOverlaySyncFrameRef = useRef<number | null>(null)
  const previewProgrammaticScrollFrameRef = useRef<number | null>(null)
  const editorProgrammaticScrollFrameRef = useRef<number | null>(null)
  const isSyncingPreviewFromEditorRef = useRef(false)
  const isSyncingEditorFromPreviewRef = useRef(false)
  const syncPreviewScrollRef = useRef<() => void>(() => {})
  const focusLockFrameRef = useRef<number | null>(null)
  const [activeMermaidError, setActiveMermaidError] = useState<{
    line: number
    title: string
    message: string
  } | null>(null)
  const [formattingCodeBlockKey, setFormattingCodeBlockKey] = useState<string | null>(null)
  const [previewRenderValue, setPreviewRenderValue] = useState(value)
  const deferredPreviewValue = useDeferredValue(localValue)
  const previewValue = previewMode ? previewRenderValue : ''
  const hasMermaidFence = useMemo(() => localValue.includes('```mermaid'), [localValue])
  const localValueLineCount = useMemo(
    () => (previewMode ? countLines(localValue) : 1),
    [localValue, previewMode]
  )
  const hasTocMarker = useMemo(() => {
    if (!previewMode) return false
    const normalized = localValue.toLowerCase()
    return (
      normalized.includes('[toc]') ||
      normalized.includes('[[toc]]') ||
      normalized.includes('<!-- toc -->')
    )
  }, [localValue, previewMode])
  const shouldTrackCursorContext = previewMode || hasMermaidFence
  const shouldUsePlainTextEditorMode = useMemo(() => {
    if (localValue.length > LARGE_DOC_PLAIN_TEXT_CHAR_THRESHOLD) return true
    return exceedsLineThreshold(localValue, LARGE_DOC_PLAIN_TEXT_LINE_THRESHOLD)
  }, [localValue])
  const shouldUseLightweightPreviewPipeline = useMemo(() => {
    if (!previewMode || !isEditorFocused || !isTypingInEditor) return false
    if (localValue.length > PREVIEW_LIVE_FAST_PATH_CHAR_THRESHOLD) return true
    if (localValueLineCount > PREVIEW_LIVE_FAST_PATH_LINE_THRESHOLD) return true
    return hasTocMarker && localValueLineCount > PREVIEW_LIVE_FAST_PATH_TOC_LINE_THRESHOLD
  }, [
    hasTocMarker,
    isEditorFocused,
    isTypingInEditor,
    localValue.length,
    localValueLineCount,
    previewMode,
  ])
  const usePlainTextEditorMode = shouldUsePlainTextEditorMode
  const shouldUseLightweightEditorHighlight = useMemo(() => {
    if (shouldUsePlainTextEditorMode) return true
    if (shouldUseLightweightPreviewPipeline) return true
    if (localValue.length > LARGE_DOC_HIGHLIGHT_CHAR_THRESHOLD) return true
    return exceedsLineThreshold(localValue, LARGE_DOC_HIGHLIGHT_LINE_THRESHOLD)
  }, [localValue, shouldUseLightweightPreviewPipeline, shouldUsePlainTextEditorMode])
  const shouldUseLineAnchorPreviewSync = useMemo(() => {
    if (!previewMode || shouldUseLightweightPreviewPipeline) return false
    if (localValue.length > PREVIEW_LIVE_FAST_PATH_CHAR_THRESHOLD) return false
    return localValueLineCount <= PREVIEW_LIVE_FAST_PATH_LINE_THRESHOLD
  }, [localValue.length, localValueLineCount, previewMode, shouldUseLightweightPreviewPipeline])
  const previewRenderDebounceMs = useMemo(() => {
    if (!previewMode || !isEditorFocused) return 0
    return shouldUseLightweightPreviewPipeline
      ? PREVIEW_RENDER_HEAVY_DOC_DEBOUNCE_MS
      : PREVIEW_RENDER_DEBOUNCE_MS
  }, [isEditorFocused, previewMode, shouldUseLightweightPreviewPipeline])

  const setSyncIntent = useCallback((mode: PreviewSyncMode) => {
    syncModeRef.current = mode
    lastSyncIntentAtRef.current = Date.now()
  }, [])

  const setCursorSyncIntent = useCallback(() => {
    setSyncIntent('cursor')
  }, [setSyncIntent])

  const setScrollSyncIntent = useCallback(() => {
    setSyncIntent('scroll')
  }, [setSyncIntent])

  // Sync from props only when not actively editing
  useEffect(() => {
    if (!isEditing) {
      setLocalValue(value)
    }
  }, [value, isEditing])

  useEffect(() => {
    if (!previewMode) return
    if (!isEditorFocused) {
      setPreviewRenderValue(deferredPreviewValue)
      return
    }

    const timeoutId = window.setTimeout(() => {
      setPreviewRenderValue(deferredPreviewValue)
    }, previewRenderDebounceMs)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [deferredPreviewValue, isEditorFocused, previewMode, previewRenderDebounceMs])

  useEffect(() => {
    if (previewMode && previewFocusMode) return
    const nextHeight = clampDescriptionPanelHeight(height ?? DEFAULT_DESCRIPTION_HEIGHT)
    setPanelHeight(nextHeight)
    resizePendingHeightRef.current = nextHeight
  }, [height, previewMode, previewFocusMode])

  useEffect(() => {
    if (!previewMode || !previewFocusMode) return

    const splitPane = splitPaneRef.current
    if (!splitPane) return
    const scrollContainer = splitPane?.closest('.right-panel')

    const updateFocusHeight = (alignToTop: boolean) => {
      if (scrollContainer instanceof HTMLElement) {
        if (alignToTop) {
          const containerRect = scrollContainer.getBoundingClientRect()
          const splitRect = splitPane.getBoundingClientRect()
          const desiredTop = containerRect.top + PREVIEW_FOCUS_TOP_GUTTER
          const delta = splitRect.top - desiredTop
          if (Math.abs(delta) > 1) {
            const maxScrollTop = Math.max(
              0,
              scrollContainer.scrollHeight - scrollContainer.clientHeight
            )
            scrollContainer.scrollTop = Math.max(
              0,
              Math.min(maxScrollTop, scrollContainer.scrollTop + delta)
            )
          }
        }

        const availableHeight =
          (scrollContainer.clientHeight - PREVIEW_FOCUS_TOP_GUTTER - PREVIEW_FOCUS_BOTTOM_GUTTER) *
          PREVIEW_FOCUS_VIEWPORT_FIT_RATIO
        const nextHeight = clampDescriptionPanelHeight(availableHeight)
        setPanelHeight((previousHeight) =>
          previousHeight === nextHeight ? previousHeight : nextHeight
        )
        resizePendingHeightRef.current = nextHeight
        return
      }

      const splitTop = splitPane.getBoundingClientRect().top + PREVIEW_FOCUS_TOP_GUTTER
      const availableHeight =
        (window.innerHeight - splitTop - PREVIEW_FOCUS_BOTTOM_GUTTER) *
        PREVIEW_FOCUS_VIEWPORT_FIT_RATIO
      const nextHeight = clampDescriptionPanelHeight(availableHeight)
      setPanelHeight((previousHeight) =>
        previousHeight === nextHeight ? previousHeight : nextHeight
      )
      resizePendingHeightRef.current = nextHeight
    }

    const frameId = window.requestAnimationFrame(() => {
      updateFocusHeight(true)
    })

    const requestFocusLockRefresh = (alignToTop: boolean) => {
      if (focusLockFrameRef.current !== null) {
        window.cancelAnimationFrame(focusLockFrameRef.current)
      }
      focusLockFrameRef.current = window.requestAnimationFrame(() => {
        focusLockFrameRef.current = null
        updateFocusHeight(alignToTop)
      })
    }

    const handleResize = () => {
      requestFocusLockRefresh(false)
    }
    const handleContainerScroll = () => {
      requestFocusLockRefresh(true)
    }

    window.addEventListener('resize', handleResize)
    if (scrollContainer instanceof HTMLElement) {
      scrollContainer.addEventListener('scroll', handleContainerScroll)
    }

    return () => {
      window.cancelAnimationFrame(frameId)
      if (focusLockFrameRef.current !== null) {
        window.cancelAnimationFrame(focusLockFrameRef.current)
        focusLockFrameRef.current = null
      }
      window.removeEventListener('resize', handleResize)
      if (scrollContainer instanceof HTMLElement) {
        scrollContainer.removeEventListener('scroll', handleContainerScroll)
      }
    }
  }, [previewMode, previewFocusMode, previewEditorSide])

  // Debounced onChange to parent
  const handleChange = useCallback(
    (newValue: string) => {
      setLocalValue(newValue)
      setIsEditing(true)
      setIsTypingInEditor(true)

      if (typingIdleTimeoutRef.current) {
        clearTimeout(typingIdleTimeoutRef.current)
      }
      typingIdleTimeoutRef.current = setTimeout(() => {
        typingIdleTimeoutRef.current = null
        setIsTypingInEditor(false)
      }, PREVIEW_TYPING_IDLE_MS)

      // Clear existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      // Debounce the onChange call
      timeoutRef.current = setTimeout(() => {
        onChange(newValue)
        // Don't set isEditing = false here anymore
      }, DEBOUNCE_DELAY)
    },
    [onChange]
  )

  const handleFocus = useCallback(() => {
    setIsEditing(true)
    setIsEditorFocused(true)
    setCursorSyncIntent()
  }, [setCursorSyncIntent])

  const handleBlur = useCallback(() => {
    // Clear any pending debounce
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    // Flush current value to parent
    onChange(localValue)
    setIsEditing(false)
    setIsEditorFocused(false)
    setIsTypingInEditor(false)
    if (typingIdleTimeoutRef.current) {
      clearTimeout(typingIdleTimeoutRef.current)
      typingIdleTimeoutRef.current = null
    }
    setScrollSyncIntent()
  }, [localValue, onChange, setScrollSyncIntent])

  const applyFormattedCodeBlock = useCallback(
    async (
      language: string,
      sourceStartLine: number | null,
      sourceEndLine: number | null,
      currentCode: string
    ) => {
      if (sourceStartLine === null || sourceEndLine === null) return

      const formatter = pluginRegistry.findCodeBlockFormatterPlugin(language)
      if (!formatter) return

      const normalizedCode = currentCode.replace(/\r\n/g, '\n').replace(/\n$/, '')
      const blockKey = `${sourceStartLine}:${sourceEndLine}:${language}`
      setFormattingCodeBlockKey(blockKey)

      try {
        const formattedCode = await formatter.format(normalizedCode, { language })
        const normalizedFormattedCode = formattedCode.replace(/\r\n/g, '\n').replace(/\n$/, '')
        if (normalizedFormattedCode === normalizedCode) return

        const updatedMarkdown = replaceCodeBlockBySourceLines(
          localValue,
          sourceStartLine,
          sourceEndLine,
          normalizedFormattedCode
        )

        if (updatedMarkdown === localValue) return

        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current)
          timeoutRef.current = null
        }

        setLocalValue(updatedMarkdown)
        onChange(updatedMarkdown)
        setIsEditing(isEditorFocused)
        setCursorSyncIntent()
      } catch (error) {
        console.error(`Failed to format ${language} code block`, error)
      } finally {
        setFormattingCodeBlockKey((current) => (current === blockKey ? null : current))
      }
    },
    [isEditorFocused, localValue, onChange, setCursorSyncIntent]
  )

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
      if (typingIdleTimeoutRef.current) {
        clearTimeout(typingIdleTimeoutRef.current)
      }
    }
  }, [])

  const commitPanelHeight = useCallback(
    (nextHeight: number) => {
      const clamped = clampDescriptionPanelHeight(nextHeight)
      setPanelHeight(clamped)
      resizePendingHeightRef.current = clamped
      onHeightChange?.(clamped)
    },
    [onHeightChange]
  )

  const updatePanelHeightDuringResize = useCallback((pointerY: number) => {
    const start = resizeStartRef.current
    if (!start) return

    const deltaY = pointerY - start.pointerY
    const nextHeight = clampDescriptionPanelHeight(start.height + deltaY)
    setPanelHeight(nextHeight)
    resizePendingHeightRef.current = nextHeight
  }, [])

  const stopResize = useCallback(() => {
    if (!resizeStartRef.current) return
    resizeStartRef.current = null
    setIsResizing(false)
    onHeightChange?.(resizePendingHeightRef.current)
  }, [onHeightChange])

  const finishResize = useCallback(() => {
    activeResizePointerIdRef.current = null
    stopResize()
  }, [stopResize])

  const startResizeAt = useCallback(
    (pointerY: number, pointerId: number | null) => {
      activeResizePointerIdRef.current = pointerId
      resizeStartRef.current = { pointerY, height: panelHeight }
      resizePendingHeightRef.current = panelHeight
      setIsResizing(true)
    },
    [panelHeight]
  )

  const handleResizePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.preventDefault()
      event.currentTarget.setPointerCapture?.(event.pointerId)
      startResizeAt(event.clientY, event.pointerId)
    },
    [startResizeAt]
  )

  const handleResizeMouseDown = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      event.preventDefault()
      startResizeAt(event.clientY, null)
    },
    [startResizeAt]
  )

  const handleResizeTouchStart = useCallback(
    (event: ReactTouchEvent<HTMLButtonElement>) => {
      const touch = event.touches[0]
      if (!touch) return
      event.preventDefault()
      startResizeAt(touch.clientY, null)
    },
    [startResizeAt]
  )

  const handleResizePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (!isResizing) return
      if (
        activeResizePointerIdRef.current !== null &&
        event.pointerId !== activeResizePointerIdRef.current
      ) {
        return
      }
      event.preventDefault()
      updatePanelHeightDuringResize(event.clientY)
    },
    [isResizing, updatePanelHeightDuringResize]
  )

  const handleResizePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (
        activeResizePointerIdRef.current !== null &&
        event.pointerId !== activeResizePointerIdRef.current
      ) {
        return
      }
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      finishResize()
    },
    [finishResize]
  )

  const handleResizePointerCancel = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (
        activeResizePointerIdRef.current !== null &&
        event.pointerId !== activeResizePointerIdRef.current
      ) {
        return
      }
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      finishResize()
    },
    [finishResize]
  )

  const handleResizeLostPointerCapture = useCallback(() => {
    if (!isResizing) return
    finishResize()
  }, [finishResize, isResizing])

  useEffect(() => {
    if (!isResizing) return

    const shouldIgnorePointer = (pointerId: number) =>
      activeResizePointerIdRef.current !== null && pointerId !== activeResizePointerIdRef.current

    const handleWindowPointerMove = (event: PointerEvent) => {
      if (shouldIgnorePointer(event.pointerId)) return
      if (event.cancelable) event.preventDefault()
      updatePanelHeightDuringResize(event.clientY)
    }

    const handleWindowPointerEnd = (event: PointerEvent) => {
      if (shouldIgnorePointer(event.pointerId)) return
      finishResize()
    }

    const handleWindowMouseMove = (event: MouseEvent) => {
      if (event.cancelable) event.preventDefault()
      updatePanelHeightDuringResize(event.clientY)
    }

    const handleWindowMouseUp = () => {
      finishResize()
    }

    const handleWindowTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      if (event.cancelable) event.preventDefault()
      updatePanelHeightDuringResize(touch.clientY)
    }

    const handleWindowTouchEnd = () => {
      finishResize()
    }

    window.addEventListener('pointermove', handleWindowPointerMove)
    window.addEventListener('pointerup', handleWindowPointerEnd)
    window.addEventListener('pointercancel', handleWindowPointerEnd)
    window.addEventListener('mousemove', handleWindowMouseMove)
    window.addEventListener('mouseup', handleWindowMouseUp)
    window.addEventListener('touchmove', handleWindowTouchMove, { passive: false })
    window.addEventListener('touchend', handleWindowTouchEnd)
    window.addEventListener('touchcancel', handleWindowTouchEnd)

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove)
      window.removeEventListener('pointerup', handleWindowPointerEnd)
      window.removeEventListener('pointercancel', handleWindowPointerEnd)
      window.removeEventListener('mousemove', handleWindowMouseMove)
      window.removeEventListener('mouseup', handleWindowMouseUp)
      window.removeEventListener('touchmove', handleWindowTouchMove)
      window.removeEventListener('touchend', handleWindowTouchEnd)
      window.removeEventListener('touchcancel', handleWindowTouchEnd)
    }
  }, [finishResize, isResizing, updatePanelHeightDuringResize])

  const handleResizeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        commitPanelHeight(panelHeight - RESIZE_HEIGHT_STEP)
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        commitPanelHeight(panelHeight + RESIZE_HEIGHT_STEP)
        return
      }
      if (event.key === 'Home') {
        event.preventDefault()
        commitPanelHeight(MIN_DESCRIPTION_HEIGHT)
        return
      }
      if (event.key === 'End') {
        event.preventDefault()
        commitPanelHeight(getDescriptionPanelMaxHeight())
      }
    },
    [commitPanelHeight, panelHeight]
  )

  const findActiveMermaidBlock = useCallback(
    (text: string, cursor: number): MermaidBlock | null => {
      if (!text.includes('```mermaid')) return null
      const regex = /```mermaid[^\n]*\n([\s\S]*?)```/gi
      let match: RegExpExecArray | null = regex.exec(text)
      let fallback: MermaidBlock | null = null

      while (match) {
        const blockStart = match.index
        const blockEnd = blockStart + match[0].length
        const content = match[1]
        const contentOffsetInBlock = match[0].indexOf(content)
        const contentStartOffset = blockStart + Math.max(0, contentOffsetInBlock)
        const contentStartLine = getCursorLineNumber(text, contentStartOffset)
        const block: MermaidBlock = {
          key: `inline-${contentStartOffset}`,
          code: content,
          contentStartLine,
        }

        if (!fallback) fallback = block
        if (cursor >= blockStart && cursor <= blockEnd) return block
        match = regex.exec(text)
      }

      return fallback
    },
    []
  )

  const activeMermaidBlock = useMemo(
    () =>
      previewMode || !hasMermaidFence ? null : findActiveMermaidBlock(localValue, cursorOffset),
    [cursorOffset, findActiveMermaidBlock, hasMermaidFence, localValue, previewMode]
  )
  const activeMermaidCode = activeMermaidBlock?.code ?? ''
  const mermaidConfig = useMemo(
    () =>
      resolveMermaidAppearanceConfig(doc.theme, {
        mermaidTheme: doc.configuration?.appearance?.mermaidTheme,
        mermaidThemeVariables: doc.configuration?.appearance?.mermaidThemeVariables,
      }),
    [
      doc.theme,
      doc.configuration?.appearance?.mermaidTheme,
      doc.configuration?.appearance?.mermaidThemeVariables,
    ]
  )

  const markdownComponents = useMemo(() => {
    if (!previewMode) return null
    return {
      ...createMarkdownEnhancementComponents({
        sourceMarkdown: shouldUseLightweightPreviewPipeline ? undefined : previewValue,
      }),
      code({
        inline,
        className,
        children,
        ...props
      }: ComponentProps<'code'> & { inline?: boolean }) {
        const match = /language-(\w+)/.exec(className || '')
        const lang = match ? match[1] : ''
        const isMermaid = lang === 'mermaid'
        const sourceStart =
          typeof (props as Record<string, unknown>)['data-source-start'] === 'string'
            ? ((props as Record<string, unknown>)['data-source-start'] as string)
            : undefined
        const sourceEnd =
          typeof (props as Record<string, unknown>)['data-source-end'] === 'string'
            ? ((props as Record<string, unknown>)['data-source-end'] as string)
            : undefined
        const sourceStartLine = parseSourceLineValue(sourceStart)
        const sourceEndLine = parseSourceLineValue(sourceEnd)
        const codeBlockKey =
          sourceStartLine !== null && sourceEndLine !== null
            ? `${sourceStartLine}:${sourceEndLine}:${lang}`
            : null
        const childrenText =
          typeof children === 'string'
            ? children
            : Array.isArray(children)
              ? children.filter((c): c is string => typeof c === 'string').join('')
              : ''

        if (!inline && isMermaid) {
          return (
            <div data-source-start={sourceStart} data-source-end={sourceEnd}>
              <MermaidDiagram
                code={childrenText.replace(/\n$/, '')}
                className="mermaid-render-area"
                theme={mermaidConfig.theme}
                themeVariables={mermaidConfig.themeVariables}
                darkMode={mermaidConfig.darkMode}
              />
            </div>
          )
        }

        if (!inline && lang && Prism.languages[lang]) {
          try {
            const highlighted = Prism.highlight(childrenText, Prism.languages[lang], lang)
            const codeElement = (
              <code
                className={className}
                dangerouslySetInnerHTML={{ __html: highlighted }}
                {...props}
              />
            )
            const formatter = pluginRegistry.findCodeBlockFormatterPlugin(lang)
            if (!formatter || sourceStartLine === null || sourceEndLine === null || !codeBlockKey) {
              return codeElement
            }

            return (
              <span className="markdown-code-block-shell has-format-action">
                <button
                  type="button"
                  className="markdown-code-format-button"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    void applyFormattedCodeBlock(lang, sourceStartLine, sourceEndLine, childrenText)
                  }}
                  aria-label={`Format ${lang} code block`}
                  title={`Format ${lang} code block`}
                  disabled={formattingCodeBlockKey === codeBlockKey}
                >
                  {formattingCodeBlockKey === codeBlockKey ? 'Formatting…' : 'Format'}
                </button>
                {codeElement}
              </span>
            )
          } catch {
            // Fall through to plain rendering when highlighting fails.
          }
        }

        const plainCodeElement = (
          <code className={className} {...props}>
            {children}
          </code>
        )

        const formatter = !inline ? pluginRegistry.findCodeBlockFormatterPlugin(lang) : undefined
        if (!formatter || sourceStartLine === null || sourceEndLine === null || !codeBlockKey) {
          return plainCodeElement
        }

        return (
          <span className="markdown-code-block-shell has-format-action">
            <button
              type="button"
              className="markdown-code-format-button"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                void applyFormattedCodeBlock(lang, sourceStartLine, sourceEndLine, childrenText)
              }}
              aria-label={`Format ${lang} code block`}
              title={`Format ${lang} code block`}
              disabled={formattingCodeBlockKey === codeBlockKey}
            >
              {formattingCodeBlockKey === codeBlockKey ? 'Formatting…' : 'Format'}
            </button>
            {plainCodeElement}
          </span>
        )
      },
    }
  }, [
    applyFormattedCodeBlock,
    formattingCodeBlockKey,
    mermaidConfig.darkMode,
    mermaidConfig.theme,
    mermaidConfig.themeVariables,
    previewMode,
    previewValue,
    shouldUseLightweightPreviewPipeline,
  ])

  const renderedMarkdown = useMemo(() => {
    if (!previewMode) return ''
    if (shouldUseLightweightPreviewPipeline) return previewValue
    return preprocessMarkdownExtensions(previewValue)
  }, [previewMode, previewValue, shouldUseLightweightPreviewPipeline])

  const isRawMermaidDocument = useMemo(
    () => (previewMode ? isRawMermaidMarkdown(previewValue) : false),
    [previewMode, previewValue]
  )

  const getEditorTextInputElement = useCallback((): HTMLTextAreaElement | null => {
    const wrapper = editorWrapperRef.current
    if (!wrapper) return null

    const previewTextarea = wrapper.querySelector<HTMLTextAreaElement>(
      '.description-preview-textarea'
    )
    if (previewTextarea) return previewTextarea

    const editorTextarea = wrapper.querySelector<HTMLTextAreaElement>('.code-editor-textarea')
    if (editorTextarea) return editorTextarea

    return null
  }, [])

  const applyPasswordManagerIgnoreHints = useCallback(
    (textInput: HTMLTextAreaElement, editorSurface: HTMLElement | null) => {
      const inputHints: Array<[string, string]> = [
        // Dashlane (official): mark non-autofill content fields.
        ['data-form-type', 'other'],
        // 1Password (official): ignore save/fill offers.
        ['data-1p-ignore', 'true'],
        ['data-op-ignore', 'true'],
        // Widely used manager-specific ignore hints.
        ['data-lpignore', 'true'],
        ['data-bwignore', 'true'],
        ['autocomplete', 'off'],
        ['autocorrect', 'off'],
        ['autocapitalize', 'off'],
        ['aria-autocomplete', 'none'],
      ]

      for (const [key, value] of inputHints) {
        if (textInput.getAttribute(key) !== value) {
          textInput.setAttribute(key, value)
        }
      }
      textInput.spellcheck = false

      if (!editorSurface) return
      if (editorSurface.getAttribute('data-form-type') !== 'other') {
        editorSurface.setAttribute('data-form-type', 'other')
      }
    },
    []
  )

  const syncEditorOverlayScroll = useCallback(() => {
    if (usePlainTextEditorMode) return

    const wrapper = editorWrapperRef.current
    if (!wrapper) return

    const editorSurface = wrapper.querySelector<HTMLElement>('.code-editor')
    const textInput = wrapper.querySelector<HTMLTextAreaElement>('.code-editor-textarea')
    const preLayer = wrapper.querySelector<HTMLElement>('.code-editor pre')
    if (!editorSurface || !textInput || !preLayer) return

    if (editorSurface.scrollTop !== 0 || editorSurface.scrollLeft !== 0) {
      editorSurface.scrollTop = 0
      editorSurface.scrollLeft = 0
    }

    const nextTransform = `translate(${-textInput.scrollLeft}px, ${-textInput.scrollTop}px)`
    if (preLayer.style.transform !== nextTransform) {
      preLayer.style.transform = nextTransform
    }
  }, [usePlainTextEditorMode])

  const scheduleEditorOverlayScrollSync = useCallback(() => {
    if (editorOverlaySyncFrameRef.current !== null) return
    editorOverlaySyncFrameRef.current = window.requestAnimationFrame(() => {
      editorOverlaySyncFrameRef.current = null
      syncEditorOverlayScroll()
    })
  }, [syncEditorOverlayScroll])

  useEffect(() => {
    return () => {
      if (editorOverlaySyncFrameRef.current !== null) {
        window.cancelAnimationFrame(editorOverlaySyncFrameRef.current)
        editorOverlaySyncFrameRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const wrapper = editorWrapperRef.current
    if (!wrapper) return

    const textInput = wrapper.querySelector<HTMLTextAreaElement>('.code-editor-textarea')
    if (!textInput) return

    const editorSurface = wrapper.querySelector<HTMLElement>('.code-editor')
    applyPasswordManagerIgnoreHints(textInput, editorSurface)
    if (usePlainTextEditorMode) return
    if (!editorSurface) return

    const handleInputScroll = () => {
      if (isSyncingEditorFromPreviewRef.current) {
        scheduleEditorOverlayScrollSync()
        return
      }
      setScrollSyncIntent()
      scheduleEditorOverlayScrollSync()
    }

    const handleEditorSurfaceScroll = () => {
      if (editorSurface.scrollTop !== 0 || editorSurface.scrollLeft !== 0) {
        editorSurface.scrollTop = 0
        editorSurface.scrollLeft = 0
      }
      scheduleEditorOverlayScrollSync()
    }

    textInput.addEventListener('scroll', handleInputScroll, { passive: true })
    editorSurface.addEventListener('scroll', handleEditorSurfaceScroll, { passive: true })
    scheduleEditorOverlayScrollSync()

    return () => {
      textInput.removeEventListener('scroll', handleInputScroll)
      editorSurface.removeEventListener('scroll', handleEditorSurfaceScroll)
    }
  }, [
    applyPasswordManagerIgnoreHints,
    scheduleEditorOverlayScrollSync,
    setScrollSyncIntent,
    previewMode,
    usePlainTextEditorMode,
  ])

  useEffect(() => {
    if (usePlainTextEditorMode) return
    scheduleEditorOverlayScrollSync()
  }, [
    localValue,
    panelHeight,
    previewMode,
    scheduleEditorOverlayScrollSync,
    usePlainTextEditorMode,
  ])

  const highlightMarkdownForEditor = useCallback(
    (code: string) => {
      if (usePlainTextEditorMode) {
        return ''
      }

      if (shouldUseLightweightEditorHighlight) {
        return escapeHtml(code)
      }

      try {
        return Prism.highlight(code, Prism.languages.markdown, 'markdown')
      } catch {
        return escapeHtml(code)
      }
    },
    [shouldUseLightweightEditorHighlight, usePlainTextEditorMode]
  )

  const updateCursorOffsetFromTarget = useCallback(
    (target: EventTarget | null) => {
      if (!(target instanceof HTMLTextAreaElement)) return
      if (!shouldTrackCursorContext) return
      const nextOffset = target.selectionStart
      setCursorOffset((previousOffset) =>
        previousOffset === nextOffset ? previousOffset : nextOffset
      )
      if (previewMode) {
        setCursorSyncIntent()
      }
    },
    [previewMode, setCursorSyncIntent, shouldTrackCursorContext]
  )

  const focusEditorLine = useCallback(
    (line: number) => {
      const input = getEditorTextInputElement()
      if (!input) return
      const { start, end } = getLineOffsetRange(localValue, line)
      input.focus()
      input.setSelectionRange(start, end)
      setCursorOffset(start)
      setCursorSyncIntent()

      const computed = window.getComputedStyle(input)
      const parsedLineHeight = Number.parseFloat(computed.lineHeight)
      const fallbackLineHeight = Number.parseFloat(computed.fontSize) * 1.5
      const lineHeight = Number.isFinite(parsedLineHeight)
        ? parsedLineHeight
        : Number.isFinite(fallbackLineHeight)
          ? fallbackLineHeight
          : 18
      const targetScrollTop = Math.max(0, (line - 1) * lineHeight - input.clientHeight * 0.35)
      input.scrollTop = targetScrollTop
      scheduleEditorOverlayScrollSync()
    },
    [getEditorTextInputElement, localValue, setCursorSyncIntent, scheduleEditorOverlayScrollSync]
  )

  const handleRawMermaidErrorChange = useCallback((diagnostic: MermaidErrorDiagnostic | null) => {
    if (!diagnostic?.line) {
      setActiveMermaidError(null)
      return
    }

    setActiveMermaidError({
      line: Math.max(1, diagnostic.line),
      title: diagnostic.title,
      message: diagnostic.message,
    })
  }, [])

  const handleInlineMermaidErrorChange = useCallback(
    (diagnostic: MermaidErrorDiagnostic | null) => {
      if (!diagnostic?.line || !activeMermaidBlock) {
        setActiveMermaidError(null)
        return
      }

      const absoluteLine = resolveAbsoluteLineFromFencedBlock(
        localValue,
        activeMermaidBlock.contentStartLine,
        diagnostic.line
      )
      setActiveMermaidError({
        line: absoluteLine,
        title: diagnostic.title,
        message: diagnostic.message,
      })
    },
    [activeMermaidBlock, localValue]
  )

  useEffect(() => {
    if (!isRawMermaidDocument && !(!previewMode && activeMermaidCode)) {
      setActiveMermaidError(null)
    }
  }, [activeMermaidCode, isRawMermaidDocument, previewMode])

  const getEditorScrollElement = useCallback(() => {
    const wrapper = editorWrapperRef.current
    if (!wrapper) return null

    const previewTextarea = wrapper.querySelector('.description-preview-textarea')
    if (previewTextarea) return previewTextarea

    const editorTextarea = wrapper.querySelector('.code-editor-textarea')
    if (editorTextarea) return editorTextarea

    if (previewMode) {
      const previewEditor = wrapper.querySelector('.description-preview-code-editor')
      if (previewEditor) return previewEditor
    }

    const editorSurface = wrapper.querySelector('.code-editor')
    if (editorSurface) return editorSurface

    return wrapper
  }, [previewMode])

  const getElementOffsetInPreview = useCallback((previewEl: HTMLElement, element: HTMLElement) => {
    const previewRect = previewEl.getBoundingClientRect()
    const elementRect = element.getBoundingClientRect()
    return elementRect.top - previewRect.top + previewEl.scrollTop
  }, [])

  const getEditorLineHeight = useCallback((editorScrollElement: Element): number => {
    if (!(editorScrollElement instanceof HTMLElement)) return 18
    const computedStyle = window.getComputedStyle(editorScrollElement)
    const parsedLineHeight = Number.parseFloat(computedStyle.lineHeight)
    const parsedFontSize = Number.parseFloat(computedStyle.fontSize)
    if (Number.isFinite(parsedLineHeight)) return parsedLineHeight
    if (Number.isFinite(parsedFontSize)) return parsedFontSize * 1.5
    return 18
  }, [])

  const getEditorCursorViewportRatio = useCallback(
    (editorScrollElement: Element, cursorLine: number) => {
      if (!(editorScrollElement instanceof HTMLElement)) return 0

      const lineHeight = getEditorLineHeight(editorScrollElement)
      const cursorY = Math.max(0, (cursorLine - 1) * lineHeight - editorScrollElement.scrollTop)
      const ratio = cursorY / Math.max(1, editorScrollElement.clientHeight)
      return Math.max(0, Math.min(1, ratio))
    },
    [getEditorLineHeight]
  )

  const getLineAlignedAnchorY = useCallback(
    (previewEl: HTMLElement, cursorLine: number): number | null => {
      const nodes = Array.from(
        previewEl.querySelectorAll<HTMLElement>('[data-source-start][data-source-end]')
      )
      if (nodes.length === 0) return null

      let bestContaining: {
        element: HTMLElement
        start: number
        end: number
        span: number
      } | null = null
      let bestBefore: { element: HTMLElement; end: number } | null = null

      for (const node of nodes) {
        const start = parseSourceLineValue(node.dataset.sourceStart)
        const end = parseSourceLineValue(node.dataset.sourceEnd)
        if (start === null || end === null) continue

        if (start <= cursorLine && cursorLine <= end) {
          const span = Math.max(0, end - start)
          if (
            !bestContaining ||
            span < bestContaining.span ||
            (span === bestContaining.span && start >= bestContaining.start)
          ) {
            bestContaining = { element: node, start, end, span }
          }
          continue
        }

        if (end < cursorLine) {
          if (!bestBefore || end > bestBefore.end) {
            bestBefore = { element: node, end }
          }
        }
      }

      if (bestContaining) {
        const top = getElementOffsetInPreview(previewEl, bestContaining.element)
        const elementHeight = Math.max(1, bestContaining.element.getBoundingClientRect().height)
        const denominator = Math.max(1, bestContaining.end - bestContaining.start)
        const withinBlock = Math.max(
          0,
          Math.min(1, (cursorLine - bestContaining.start) / denominator)
        )
        return top + withinBlock * elementHeight
      }

      if (bestBefore) {
        return getElementOffsetInPreview(previewEl, bestBefore.element)
      }

      return null
    },
    [getElementOffsetInPreview]
  )

  const markPreviewScrollFromEditor = useCallback(() => {
    isSyncingPreviewFromEditorRef.current = true
    if (previewProgrammaticScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(previewProgrammaticScrollFrameRef.current)
    }
    previewProgrammaticScrollFrameRef.current = window.requestAnimationFrame(() => {
      previewProgrammaticScrollFrameRef.current = null
      isSyncingPreviewFromEditorRef.current = false
    })
  }, [])

  const markEditorScrollFromPreview = useCallback(() => {
    isSyncingEditorFromPreviewRef.current = true
    if (editorProgrammaticScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(editorProgrammaticScrollFrameRef.current)
    }
    editorProgrammaticScrollFrameRef.current = window.requestAnimationFrame(() => {
      editorProgrammaticScrollFrameRef.current = null
      isSyncingEditorFromPreviewRef.current = false
    })
  }, [])

  const syncPreviewScroll = useCallback(() => {
    if (!previewMode) return

    const editorScrollElement = getEditorScrollElement()
    const previewEl = livePreviewRef.current
    if (!editorScrollElement || !previewEl) return

    const editorScrollable = editorScrollElement.scrollHeight - editorScrollElement.clientHeight
    const previewScrollable = previewEl.scrollHeight - previewEl.clientHeight
    const previewHasLayout = previewEl.getBoundingClientRect().height > 0
    if (previewScrollable <= 0) {
      previewEl.scrollTop = 0
      return
    }

    const applyCursorSync = (): boolean => {
      const cursorLine = getCursorLineNumber(localValue, cursorOffset)
      const cursorViewportRatio = getEditorCursorViewportRatio(editorScrollElement, cursorLine)
      const totalLines = Math.max(1, localValueLineCount)
      const lineRatio =
        totalLines <= 1 ? 0 : Math.max(0, Math.min(1, (cursorLine - 1) / (totalLines - 1)))

      const lineAnchorY = shouldUseLineAnchorPreviewSync
        ? getLineAlignedAnchorY(previewEl, cursorLine)
        : null
      if (lineAnchorY !== null && previewHasLayout) {
        const target = lineAnchorY - cursorViewportRatio * previewEl.clientHeight
        const nextScrollTop = Math.max(0, Math.min(previewScrollable, target))
        if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
          markPreviewScrollFromEditor()
          previewEl.scrollTop = nextScrollTop
        }
        return true
      }

      const nextScrollTop = lineRatio * previewScrollable
      if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
        markPreviewScrollFromEditor()
        previewEl.scrollTop = nextScrollTop
      }
      return true
    }

    const applyScrollSync = (): boolean => {
      if (editorScrollable <= 0) return false
      const scrollRatio = editorScrollElement.scrollTop / editorScrollable
      const nextScrollTop = scrollRatio * previewScrollable
      if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
        markPreviewScrollFromEditor()
        previewEl.scrollTop = nextScrollTop
      }
      return true
    }

    if (editorScrollable <= 0) {
      if (!isEditorFocused) return
      void applyCursorSync()
      return
    }

    if (!isEditorFocused) {
      void applyScrollSync()
      return
    }

    const withinSyncWindow = Date.now() - lastSyncIntentAtRef.current <= SYNC_MODE_HYSTERESIS_MS
    const activeMode: PreviewSyncMode = withinSyncWindow
      ? syncModeRef.current
      : ('scroll' as PreviewSyncMode)

    if (activeMode === 'cursor') {
      if (applyCursorSync()) return
      void applyScrollSync()
      return
    }

    if (applyScrollSync()) return
    void applyCursorSync()
  }, [
    cursorOffset,
    getEditorCursorViewportRatio,
    getEditorScrollElement,
    getLineAlignedAnchorY,
    isEditorFocused,
    markPreviewScrollFromEditor,
    localValueLineCount,
    localValue,
    previewMode,
    shouldUseLineAnchorPreviewSync,
  ])

  useEffect(() => {
    syncPreviewScrollRef.current = syncPreviewScroll
  }, [syncPreviewScroll])

  const scheduleSyncPreviewScroll = useCallback(() => {
    if (syncAnimationFrameRef.current !== null) return
    syncAnimationFrameRef.current = window.requestAnimationFrame(() => {
      syncAnimationFrameRef.current = null
      syncPreviewScrollRef.current()
    })
  }, [])

  useEffect(() => {
    return () => {
      if (syncAnimationFrameRef.current !== null) {
        window.cancelAnimationFrame(syncAnimationFrameRef.current)
        syncAnimationFrameRef.current = null
      }
      if (previewProgrammaticScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(previewProgrammaticScrollFrameRef.current)
        previewProgrammaticScrollFrameRef.current = null
      }
      if (editorProgrammaticScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(editorProgrammaticScrollFrameRef.current)
        editorProgrammaticScrollFrameRef.current = null
      }
      isSyncingPreviewFromEditorRef.current = false
      isSyncingEditorFromPreviewRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!previewMode) return

    const editorScrollElement = getEditorScrollElement()
    if (!editorScrollElement) return

    const handleScroll = () => {
      if (isSyncingEditorFromPreviewRef.current) return
      setScrollSyncIntent()
      scheduleSyncPreviewScroll()
    }
    editorScrollElement.addEventListener('scroll', handleScroll, { passive: true })
    scheduleSyncPreviewScroll()

    return () => {
      editorScrollElement.removeEventListener('scroll', handleScroll)
    }
  }, [
    previewMode,
    previewEditorSide,
    getEditorScrollElement,
    scheduleSyncPreviewScroll,
    setScrollSyncIntent,
  ])

  useEffect(() => {
    if (!previewMode) return

    const previewEl = livePreviewRef.current
    const editorScrollElement = getEditorScrollElement()
    if (!previewEl || !editorScrollElement) return

    const handlePreviewScroll = () => {
      if (isSyncingPreviewFromEditorRef.current) return

      const activeElement = document.activeElement
      const editorHasDomFocus =
        activeElement instanceof HTMLElement && editorScrollElement.contains(activeElement)
      if (editorHasDomFocus) return

      const previewScrollable = previewEl.scrollHeight - previewEl.clientHeight
      const editorScrollable = editorScrollElement.scrollHeight - editorScrollElement.clientHeight
      if (previewScrollable <= 0 || editorScrollable <= 0) return

      const nextScrollTop = (previewEl.scrollTop / previewScrollable) * editorScrollable
      if (Math.abs(editorScrollElement.scrollTop - nextScrollTop) <= 1) return

      markEditorScrollFromPreview()
      editorScrollElement.scrollTop = nextScrollTop
      if (!usePlainTextEditorMode) {
        scheduleEditorOverlayScrollSync()
      }
    }

    previewEl.addEventListener('scroll', handlePreviewScroll, { passive: true })
    return () => {
      previewEl.removeEventListener('scroll', handlePreviewScroll)
    }
  }, [
    getEditorScrollElement,
    markEditorScrollFromPreview,
    previewMode,
    previewEditorSide,
    scheduleEditorOverlayScrollSync,
    usePlainTextEditorMode,
  ])

  useEffect(() => {
    if (!previewMode) return
    if (isTypingInEditor && shouldUseLightweightPreviewPipeline) return
    scheduleSyncPreviewScroll()
  }, [
    cursorOffset,
    isEditorFocused,
    isTypingInEditor,
    previewMode,
    previewValue,
    scheduleSyncPreviewScroll,
    shouldUseLightweightPreviewPipeline,
  ])

  const editorWrapperStyle = useMemo<CSSProperties | undefined>(
    () => (previewMode ? undefined : { height: `${panelHeight}px` }),
    [previewMode, panelHeight]
  )

  const splitPaneStyle = useMemo<CSSProperties>(
    () => ({ height: `${panelHeight}px` }),
    [panelHeight]
  )
  const panelMaxHeight = getDescriptionPanelMaxHeight()
  const editorClassName = `${previewMode ? 'code-editor description-preview-code-editor' : 'code-editor'}${usePlainTextEditorMode ? ' code-editor-plain-text' : ''}`
  const textareaClassName = previewMode
    ? 'code-editor-textarea description-preview-textarea'
    : 'code-editor-textarea'

  const editorPane = (
    <div className="description-pane description-pane-editor">
      <div className="editor-wrapper" ref={editorWrapperRef} style={editorWrapperStyle}>
        {usePlainTextEditorMode ? (
          <div className={editorClassName}>
            <textarea
              value={localValue}
              onChange={(event) => {
                if (shouldTrackCursorContext) {
                  setCursorSyncIntent()
                }
                handleChange(event.target.value)
              }}
              className={textareaClassName}
              onFocus={handleFocus}
              onBlur={handleBlur}
              onKeyUp={(event) => {
                updateCursorOffsetFromTarget(event.target)
              }}
              onClick={(event) => {
                updateCursorOffsetFromTarget(event.target)
              }}
              onSelect={(event) => {
                updateCursorOffsetFromTarget(event.target)
              }}
              spellCheck={false}
              style={{
                width: '100%',
                height: '100%',
                padding: 10,
                boxSizing: 'border-box',
                border: 'none',
                borderRadius: 0,
                outline: 'none',
                resize: 'none',
                fontFamily: '"Fira Code", "Fira Mono", monospace',
                fontSize: 12,
                lineHeight: 1.5,
                backgroundColor: 'var(--bg, #f8f9fa)',
                color: 'var(--ink, #202124)',
              }}
            />
          </div>
        ) : (
          <Editor
            value={localValue}
            onValueChange={(nextValue) => {
              if (shouldTrackCursorContext) {
                setCursorSyncIntent()
              }
              handleChange(nextValue)
            }}
            highlight={highlightMarkdownForEditor}
            preClassName="language-markdown"
            padding={10}
            className={editorClassName}
            textareaClassName={textareaClassName}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onKeyUp={(event) => {
              updateCursorOffsetFromTarget(event.target)
            }}
            onClick={(event) => {
              updateCursorOffsetFromTarget(event.target)
            }}
            onSelect={(event) => {
              updateCursorOffsetFromTarget(event.target)
            }}
            style={{
              fontFamily: '"Fira Code", "Fira Mono", monospace',
              fontSize: 12,
              backgroundColor: 'var(--bg, #f8f9fa)',
              color: 'var(--ink, #202124)',
              borderRadius: previewMode ? 0 : 4,
              border: previewMode ? 'none' : '1px solid var(--border, #ddd)',
              minHeight: previewMode ? '100%' : '100px',
            }}
          />
        )}
      </div>
    </div>
  )

  const livePreviewPane = (
    <div className="description-pane description-preview-pane" ref={livePreviewRef}>
      {isRawMermaidDocument ? (
        <MermaidDiagram
          code={previewValue.trim()}
          className="mermaid-render-area"
          theme={mermaidConfig.theme}
          themeVariables={mermaidConfig.themeVariables}
          darkMode={mermaidConfig.darkMode}
          onErrorChange={handleRawMermaidErrorChange}
        />
      ) : (
        <div className="markdown-body description-markdown-preview">
          <ReactMarkdown
            remarkPlugins={
              shouldUseLightweightPreviewPipeline
                ? [remarkGfm]
                : [remarkGfm, annotateMarkdownSourceLines]
            }
            components={markdownComponents ?? undefined}
          >
            {renderedMarkdown || '*No description yet.*'}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )

  return (
    <div className="form-group description-group">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label>Description</label>
        {onOpenDetails && (
          <button
            className="btn-icon-text"
            onClick={onOpenDetails}
            title="Open in full screen modal"
            style={{
              fontSize: '11px',
              padding: '2px 6px',
              height: 'auto',
              background: 'transparent',
              border: 'none',
              color: 'var(--accent)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <i className="fa-solid fa-expand" />
            Preview
          </button>
        )}
      </div>

      {activeMermaidError && (
        <div className="description-mermaid-error-banner" role="status" aria-live="polite">
          <div className="description-mermaid-error-copy">
            <strong>{activeMermaidError.title}</strong>
            <span>{activeMermaidError.message}</span>
          </div>
          <button
            type="button"
            className="description-mermaid-error-jump"
            onClick={() => focusEditorLine(activeMermaidError.line)}
          >
            {`Jump to line ${activeMermaidError.line}`}
          </button>
        </div>
      )}

      {previewMode ? (
        <div
          ref={splitPaneRef}
          className={`description-preview-split ${previewEditorSide === 'right' ? 'editor-right' : 'editor-left'} ${previewFocusMode ? 'focus-mode' : ''}`}
          style={splitPaneStyle}
        >
          {previewEditorSide === 'right' ? (
            <>
              {livePreviewPane}
              {editorPane}
            </>
          ) : (
            <>
              {editorPane}
              {livePreviewPane}
            </>
          )}
        </div>
      ) : (
        editorPane
      )}

      {!(previewMode && previewFocusMode) && (
        <button
          type="button"
          className={`description-resize-handle ${isResizing ? 'is-resizing' : ''}`}
          onPointerDown={handleResizePointerDown}
          onMouseDown={handleResizeMouseDown}
          onTouchStart={handleResizeTouchStart}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerUp}
          onPointerCancel={handleResizePointerCancel}
          onLostPointerCapture={handleResizeLostPointerCapture}
          onKeyDown={handleResizeKeyDown}
          aria-label="Resize description panel"
          role="separator"
          aria-orientation="horizontal"
          aria-valuemin={MIN_DESCRIPTION_HEIGHT}
          aria-valuemax={panelMaxHeight}
          aria-valuenow={panelHeight}
          title="Drag or use Arrow keys to resize description area"
        >
          <span className="description-resize-handle-grip" aria-hidden="true" />
        </button>
      )}

      {!previewMode && activeMermaidCode && (
        <div className="mermaid-preview-container">
          <div className="mermaid-preview-header">
            <span className="mermaid-status">
              <div className="status-dot valid" />
              Mermaid Preview
            </span>
          </div>
          <MermaidDiagram
            code={activeMermaidCode}
            className="mermaid-render-area"
            theme={mermaidConfig.theme}
            themeVariables={mermaidConfig.themeVariables}
            darkMode={mermaidConfig.darkMode}
            onErrorChange={handleInlineMermaidErrorChange}
          />
        </div>
      )}
    </div>
  )
}
