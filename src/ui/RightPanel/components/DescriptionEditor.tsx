import {
  memo,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useMemo,
  useDeferredValue,
} from 'react'
import ReactMarkdown from 'react-markdown'
import Editor from 'react-simple-code-editor'
import remarkGfm from 'remark-gfm'

import { INPUT_DEBOUNCE_DELAY } from './constants'
import {
  mapCaretThroughEdit,
  mapSourceLineThroughEdit,
  measureDocumentEditLines,
} from './descriptionEditor/documentEdits'
import {
  detectHistoryNavigation,
  resolveEditorPlatform,
  resolveHistoryCaretOffset,
} from './descriptionEditor/editorHistory'
import {
  capturePreviewViewAnchor,
  measureEditorSpanGeometry,
  resolveEditorScrollTopAfterEdit,
  resolvePreviewScrollTopForAnchor,
} from './descriptionEditor/editViewAnchors'
import {
  collectPreviewTextNodes,
  createDomRangesForPreviewText,
  decorateHighlightedHtmlWithFindMarks,
  mapSourceMatchesToPreviewText,
  renderSourceWithFindMarks,
} from './descriptionEditor/findHighlight'
import {
  findAdjacentMatchIndex,
  findMatches,
  getFindQueryError,
  isFindShortcut,
  isReplaceShortcut,
  replaceAllMatches,
  replaceMatchAt,
} from './descriptionEditor/findReplace'
import {
  DESCRIPTION_FIND_REQUEST_EVENT,
  isDescriptionFindRequestEvent,
} from './descriptionEditor/findReplaceRequest'
import {
  findActiveTopLevelMermaidBlock,
  hasTopLevelMermaidFence,
} from './descriptionEditor/mermaidFences'
import {
  mapEditorScrollTopToPreview,
  mapPreviewScrollTopToEditor,
  measureMarkdownScrollAnchors,
} from './descriptionEditor/scrollAnchors'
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
import { createMarkdownComponents } from '../../markdown/createMarkdownComponents'
import { MarkdownPreviewLimitNotice } from '../../markdown/MarkdownPreviewLimitNotice'
import { assessMarkdownPreview } from '../../markdown/previewPolicy'
import { MermaidDiagram } from '../../MermaidDiagram'
import { copyTextToClipboard } from '../../utils/exportMedia'
import { preprocessMarkdownExtensions } from '../../utils/markdownEnhancements'
import Prism from '../../utils/prism-setup'

import type { DocumentEditLines } from './descriptionEditor/documentEdits'
import type { HistoryRevision } from './descriptionEditor/editorHistory'
import type { EditorSpanGeometry, PreviewViewAnchor } from './descriptionEditor/editViewAnchors'
import type { MarkdownScrollAnchor } from './descriptionEditor/scrollAnchors'
import type { MermaidBlock, PreviewSyncMode } from './descriptionEditor/shared'
import type { TGraphDoc } from '../../../core/graphSchema'
import type { MermaidErrorDiagnostic } from '../../utils/mermaidErrorDiagnostics'
import type {
  CSSProperties,
  FocusEvent as ReactFocusEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  TouchEvent as ReactTouchEvent,
} from 'react'
import type { Components } from 'react-markdown'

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
const EDITOR_PLATFORM = resolveEditorPlatform()

type SynchronizedScrollPane = 'editor' | 'preview'

interface PendingSynchronizedScroll {
  readonly pane: SynchronizedScrollPane
  readonly scrollTop: number
}

/**
 * The view to put back after a preview-initiated rewrite of the document.
 *
 * Restoration happens in two stages because the preview render is debounced behind the editor: the
 * caret and the editor scroll are restored as soon as React commits the new value, and the preview
 * is re-anchored once its own render catches up.
 */
interface PendingPreviewEdit {
  readonly nextValue: string
  readonly caret: number
  readonly editorScrollTop: number
  readonly editLines: DocumentEditLines | null
  readonly editorSpanBefore: EditorSpanGeometry | null
  readonly previewAnchor: PreviewViewAnchor | null
  editorRestored: boolean
}

interface MarkdownScrollAnchorCache {
  readonly markdown: string
  readonly renderedMarkdown: string
  readonly highlightLayer: HTMLElement
  readonly editorScrollHeight: number
  readonly editorClientHeight: number
  readonly editorClientWidth: number
  readonly previewScrollHeight: number
  readonly previewClientHeight: number
  readonly previewClientWidth: number
  readonly anchors: readonly MarkdownScrollAnchor[]
}

interface MarkdownPreviewContentProps {
  readonly markdown: string
  readonly components?: Components
}

const MARKDOWN_REMARK_PLUGINS = [remarkGfm, annotateMarkdownSourceLines]

const MarkdownPreviewContent = memo(function MarkdownPreviewContent({
  markdown,
  components,
}: MarkdownPreviewContentProps) {
  return (
    <ReactMarkdown remarkPlugins={MARKDOWN_REMARK_PLUGINS} components={components}>
      {markdown || '*No description yet.*'}
    </ReactMarkdown>
  )
})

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

function getTextOffsetClientTop(root: HTMLElement, content: string, offset: number): number | null {
  const clampedOffset = Math.max(0, Math.min(offset, content.length))
  let previousOffset = clampedOffset - 1
  while (
    previousOffset >= 0 &&
    (content[previousOffset] === '\n' || content[previousOffset] === '\r')
  ) {
    previousOffset -= 1
  }

  let lineBreaks = 0
  for (let index = previousOffset + 1; index < clampedOffset; index += 1) {
    if (content[index] === '\n') lineBreaks += 1
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let consumed = 0
  let textNode = walker.nextNode()
  let caretNode: Text | null = null
  let caretOffset = 0
  let previousNode: Text | null = null
  let previousNodeOffset = 0

  while (textNode) {
    const node = textNode as Text
    const length = node.data.length
    const end = consumed + length

    if (!previousNode && previousOffset >= consumed && previousOffset < end) {
      previousNode = node
      previousNodeOffset = previousOffset - consumed
    }
    if (!caretNode && clampedOffset >= consumed && clampedOffset <= end) {
      caretNode = node
      caretOffset = clampedOffset - consumed
    }

    if (caretNode && (previousOffset < 0 || previousNode)) break

    consumed = end
    textNode = walker.nextNode()
  }

  const usePreviousCharacter = clampedOffset === content.length || lineBreaks > 0
  if (caretNode && !usePreviousCharacter) {
    const range = document.createRange()
    range.setStart(caretNode, caretOffset)
    range.collapse(true)
    const rect = range.getClientRects().item(0) ?? range.getBoundingClientRect()
    if (rect.width > 0 || rect.height > 0) return rect.top
  }

  if (!previousNode) return null

  const previousRange = document.createRange()
  previousRange.setStart(previousNode, previousNodeOffset)
  previousRange.setEnd(previousNode, previousNodeOffset + 1)
  const previousRect = previousRange.getBoundingClientRect()
  if (previousRect.width <= 0 && previousRect.height <= 0) return null
  if (lineBreaks === 0) return previousRect.top

  const computedStyle = window.getComputedStyle(root)
  const parsedLineHeight = Number.parseFloat(computedStyle.lineHeight)
  const lineHeight = Number.isFinite(parsedLineHeight)
    ? parsedLineHeight
    : Math.max(1, previousRect.height)
  return previousRect.top + lineBreaks * lineHeight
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
  const pendingSynchronizedScrollRef = useRef<PendingSynchronizedScroll | null>(null)
  const scrollAnchorCacheRef = useRef<MarkdownScrollAnchorCache | null>(null)
  const syncPreviewScrollRef = useRef<() => void>(() => {})
  const focusLockFrameRef = useRef<number | null>(null)
  const historyNavigationRevisionRef = useRef<HistoryRevision | null>(null)
  const pendingHistoryCaretRef = useRef<number | null>(null)
  const pendingPreviewEditRef = useRef<PendingPreviewEdit | null>(null)
  const [activeMermaidError, setActiveMermaidError] = useState<{
    line: number
    title: string
    message: string
  } | null>(null)
  const [pendingPreviewActionKey, setPendingPreviewActionKey] = useState<string | null>(null)
  const [copyContentStatus, setCopyContentStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copyContentResetRef = useRef<number | null>(null)
  const [findOpen, setFindOpen] = useState(false)
  const [replaceOpen, setReplaceOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [replaceQuery, setReplaceQuery] = useState('')
  const [findCaseSensitive, setFindCaseSensitive] = useState(false)
  const [findRegex, setFindRegex] = useState(false)
  const [findMatchIndex, setFindMatchIndex] = useState(-1)
  const findInputRef = useRef<HTMLInputElement | null>(null)
  const replaceInputRef = useRef<HTMLInputElement | null>(null)
  const [previewRenderValue, setPreviewRenderValue] = useState(value)
  const deferredPreviewValue = useDeferredValue(localValue)
  const previewValue = previewMode ? previewRenderValue : ''
  const hasMermaidFence = useMemo(() => hasTopLevelMermaidFence(localValue), [localValue])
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
  const isHeavyPreviewDocument = useMemo(() => {
    if (!previewMode) return false
    if (localValue.length > PREVIEW_LIVE_FAST_PATH_CHAR_THRESHOLD) return true
    if (localValueLineCount > PREVIEW_LIVE_FAST_PATH_LINE_THRESHOLD) return true
    return hasTocMarker && localValueLineCount > PREVIEW_LIVE_FAST_PATH_TOC_LINE_THRESHOLD
  }, [hasTocMarker, localValue.length, localValueLineCount, previewMode])
  const usePlainTextEditorMode = shouldUsePlainTextEditorMode && !findOpen
  const shouldUseLightweightEditorHighlight = useMemo(() => {
    if (shouldUsePlainTextEditorMode) return true
    if (isEditorFocused && isTypingInEditor && isHeavyPreviewDocument) return true
    if (localValue.length > LARGE_DOC_HIGHLIGHT_CHAR_THRESHOLD) return true
    return exceedsLineThreshold(localValue, LARGE_DOC_HIGHLIGHT_LINE_THRESHOLD)
  }, [
    isEditorFocused,
    isHeavyPreviewDocument,
    isTypingInEditor,
    localValue,
    shouldUsePlainTextEditorMode,
  ])
  const previewRenderDebounceMs = useMemo(() => {
    if (!previewMode || !isEditorFocused) return 0
    return isHeavyPreviewDocument
      ? PREVIEW_RENDER_HEAVY_DOC_DEBOUNCE_MS
      : PREVIEW_RENDER_DEBOUNCE_MS
  }, [isEditorFocused, isHeavyPreviewDocument, previewMode])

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

  const queueCopyContentStatusReset = useCallback(() => {
    if (copyContentResetRef.current !== null) {
      window.clearTimeout(copyContentResetRef.current)
    }
    copyContentResetRef.current = window.setTimeout(() => {
      copyContentResetRef.current = null
      setCopyContentStatus('idle')
    }, 1600)
  }, [])

  const handleCopyAllContent = useCallback(async () => {
    const result = await copyTextToClipboard(localValue)
    setCopyContentStatus(result.ok ? 'copied' : 'failed')
    queueCopyContentStatusReset()
  }, [localValue, queueCopyContentStatusReset])

  useEffect(() => {
    return () => {
      if (copyContentResetRef.current !== null) {
        window.clearTimeout(copyContentResetRef.current)
      }
    }
  }, [])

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
    // Do not arm cursor sync on focus alone. After preview-led scrolling the caret may sit
    // outside the viewport; cursor sync on focus yanks the preview back to that stale caret.
    // Caret movement (click/select/keyup/find) still arms cursor sync explicitly.
  }, [])

  const handleBlur = useCallback(
    (event: ReactFocusEvent<HTMLElement>) => {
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

      // Stay in the current sync mode when focus moves within the description chrome
      // (find bar, header actions). Only treat leaving the group as scroll-led.
      const group = editorWrapperRef.current?.closest('.description-group')
      const nextFocus = event.relatedTarget
      const stayingInDescription =
        nextFocus instanceof Node && group instanceof Node && group.contains(nextFocus)
      if (!stayingInDescription) {
        setScrollSyncIntent()
      }
    },
    [localValue, onChange, setScrollSyncIntent]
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

  const getEditorHighlightLayer = useCallback(
    () => editorWrapperRef.current?.querySelector<HTMLElement>('.code-editor pre') ?? null,
    []
  )

  /**
   * Replace the document on behalf of something the user activated in the preview.
   *
   * Preview affordances act on a block the user can see rather than on the caret, so the view has
   * to survive the rewrite: the caret keeps its place in the text, each pane keeps showing the
   * lines it was showing, and the panes stay aligned with each other. Both panes are re-anchored to
   * source lines rather than to pixel offsets, because an edit above the viewport changes the
   * height of everything under it.
   *
   * Any future preview-driven edit should go through here rather than calling `onChange` directly.
   */
  const applyPreviewDocumentEdit = useCallback(
    (nextValue: string): boolean => {
      if (nextValue === localValue) return false

      const textInput = getEditorTextInputElement()
      const highlightLayer = getEditorHighlightLayer()
      const previewElement = livePreviewRef.current
      const editLines = measureDocumentEditLines(localValue, nextValue)

      const capturedAnchor = previewElement ? capturePreviewViewAnchor(previewElement) : null

      pendingPreviewEditRef.current = {
        nextValue,
        caret: textInput ? mapCaretThroughEdit(localValue, nextValue, textInput.selectionStart) : 0,
        editorScrollTop: textInput?.scrollTop ?? 0,
        editLines,
        editorSpanBefore:
          textInput && highlightLayer && editLines
            ? measureEditorSpanGeometry(
                textInput,
                highlightLayer,
                localValue,
                editLines.startLine,
                editLines.previousEndLine
              )
            : null,
        previewAnchor: capturedAnchor
          ? {
              sourceLine: mapSourceLineThroughEdit(
                localValue,
                nextValue,
                capturedAnchor.sourceLine
              ),
              viewportOffset: capturedAnchor.viewportOffset,
            }
          : null,
        editorRestored: false,
      }

      // The edit is already complete, so the pending keystroke debounce would only flush a stale
      // value over the top of it.
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }

      setLocalValue(nextValue)
      onChange(nextValue)
      setIsEditing(isEditorFocused)
      // The request came from the preview rather than the caret, so the panes stay anchored by
      // scroll position instead of jumping to wherever the caret happens to sit.
      setScrollSyncIntent()
      return true
    },
    [
      getEditorHighlightLayer,
      getEditorTextInputElement,
      isEditorFocused,
      localValue,
      onChange,
      setScrollSyncIntent,
    ]
  )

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
      setPendingPreviewActionKey(blockKey)

      try {
        const formattedCode = await formatter.format(normalizedCode, { language })
        const normalizedFormattedCode = formattedCode.replace(/\r\n/g, '\n').replace(/\n$/, '')
        if (normalizedFormattedCode === normalizedCode) return

        applyPreviewDocumentEdit(
          replaceCodeBlockBySourceLines(
            localValue,
            sourceStartLine,
            sourceEndLine,
            normalizedFormattedCode
          )
        )
      } catch (error) {
        console.error(`Failed to format ${language} code block`, error)
      } finally {
        setPendingPreviewActionKey((current) => (current === blockKey ? null : current))
      }
    },
    [applyPreviewDocumentEdit, localValue]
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
    (text: string, cursor: number): MermaidBlock | null =>
      findActiveTopLevelMermaidBlock(text, cursor),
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

  const previewAssessment = useMemo(
    () => (previewMode ? assessMarkdownPreview(previewValue) : null),
    [previewMode, previewValue]
  )

  const markdownComponents = useMemo(() => {
    if (!previewMode || !previewAssessment?.supported) return null
    return createMarkdownComponents({
      sourceMarkdown: previewValue,
      mermaid: {
        className: 'mermaid-render-area',
        theme: mermaidConfig.theme,
        themeVariables: mermaidConfig.themeVariables,
        darkMode: mermaidConfig.darkMode,
      },
      formatAction: {
        pendingKey: pendingPreviewActionKey,
        onFormat: ({ language, source, sourceStartLine, sourceEndLine }) =>
          applyFormattedCodeBlock(language, sourceStartLine, sourceEndLine, source),
      },
    })
  }, [
    applyFormattedCodeBlock,
    pendingPreviewActionKey,
    mermaidConfig.darkMode,
    mermaidConfig.theme,
    mermaidConfig.themeVariables,
    previewMode,
    previewAssessment,
    previewValue,
  ])

  const renderedMarkdown = useMemo(() => {
    if (!previewMode || !previewAssessment?.supported) return ''
    return preprocessMarkdownExtensions(previewValue)
  }, [previewAssessment, previewMode, previewValue])

  const isRawMermaidDocument = useMemo(
    () =>
      previewMode && previewAssessment?.supported ? isRawMermaidMarkdown(previewValue) : false,
    [previewAssessment, previewMode, previewValue]
  )

  const applyHistoryCaret = useCallback(
    (caret: number) => {
      const input = getEditorTextInputElement()
      if (!input) return

      const clamped = Math.max(0, Math.min(caret, input.value.length))
      if (input.selectionStart !== clamped || input.selectionEnd !== clamped) {
        input.setSelectionRange(clamped, clamped)
      }
      setCursorOffset((previousOffset) => (previousOffset === clamped ? previousOffset : clamped))
      setCursorSyncIntent()
    },
    [getEditorTextInputElement, setCursorSyncIntent]
  )

  const captureHistoryCaret = useCallback(
    (nextValue: string) => {
      const previousRevision = historyNavigationRevisionRef.current
      historyNavigationRevisionRef.current = null
      if (!previousRevision) return

      const caret = resolveHistoryCaretOffset(previousRevision, nextValue)
      if (caret === null) return

      // Correct the caret the editor just restored before anything can observe it, then re-assert
      // it after React commits the restored value.
      pendingHistoryCaretRef.current = caret
      applyHistoryCaret(caret)
    },
    [applyHistoryCaret]
  )

  // The editor restores the caret recorded with the target history entry, which can sit anywhere in
  // the document. Re-anchor it to the span the history step actually changed.
  useLayoutEffect(() => {
    const caret = pendingHistoryCaretRef.current
    if (caret === null) return
    pendingHistoryCaretRef.current = null
    applyHistoryCaret(caret)
  }, [localValue, applyHistoryCaret])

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

  const preserveEditorScrollAfterFocus = useCallback(() => {
    // Browser caret-reveal after focus can undo a preview-led editor scrollTop. Re-assert the
    // viewport when we are still scroll-led so returning to the editor does not jump.
    if (syncModeRef.current !== 'scroll') return
    const input = getEditorTextInputElement()
    if (!input) return
    const preserved = input.scrollTop
    const restore = () => {
      if (syncModeRef.current !== 'scroll') return
      if (Math.abs(input.scrollTop - preserved) <= 1) return
      pendingSynchronizedScrollRef.current = { pane: 'editor', scrollTop: preserved }
      input.scrollTop = preserved
      scheduleEditorOverlayScrollSync()
    }
    window.requestAnimationFrame(() => {
      restore()
      window.requestAnimationFrame(restore)
    })
  }, [getEditorTextInputElement, scheduleEditorOverlayScrollSync])

  const handleEditorFocus = useCallback(() => {
    handleFocus()
    preserveEditorScrollAfterFocus()
  }, [handleFocus, preserveEditorScrollAfterFocus])

  useEffect(() => {
    return () => {
      if (editorOverlaySyncFrameRef.current !== null) {
        window.cancelAnimationFrame(editorOverlaySyncFrameRef.current)
        editorOverlaySyncFrameRef.current = null
      }
    }
  }, [])

  // Stage one of restoring the view after a preview-driven rewrite: the caret keeps its place in
  // the text, and the editor keeps showing the lines it was showing.
  useLayoutEffect(() => {
    const pending = pendingPreviewEditRef.current
    if (!pending || pending.editorRestored) return
    if (localValue !== pending.nextValue) return
    pending.editorRestored = true

    const textInput = getEditorTextInputElement()
    if (!textInput) return

    const caret = Math.max(0, Math.min(pending.caret, textInput.value.length))
    if (textInput.selectionStart !== caret || textInput.selectionEnd !== caret) {
      textInput.setSelectionRange(caret, caret)
    }
    setCursorOffset((previousOffset) => (previousOffset === caret ? previousOffset : caret))

    const highlightLayer = getEditorHighlightLayer()
    const spanAfter =
      highlightLayer && pending.editLines
        ? measureEditorSpanGeometry(
            textInput,
            highlightLayer,
            localValue,
            pending.editLines.startLine,
            pending.editLines.nextEndLine
          )
        : null
    textInput.scrollTop = resolveEditorScrollTopAfterEdit(
      pending.editorScrollTop,
      pending.editorSpanBefore,
      spanAfter
    )
    scheduleEditorOverlayScrollSync()
  }, [
    localValue,
    getEditorHighlightLayer,
    getEditorTextInputElement,
    scheduleEditorOverlayScrollSync,
  ])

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

  const findMatchList = useMemo(
    () =>
      findMatches(localValue, findQuery, {
        caseSensitive: findCaseSensitive,
        regex: findRegex,
      }),
    [findCaseSensitive, findQuery, findRegex, localValue]
  )

  const findQueryError = useMemo(
    () => getFindQueryError(findQuery, { caseSensitive: findCaseSensitive, regex: findRegex }),
    [findCaseSensitive, findQuery, findRegex]
  )

  const highlightMarkdownForEditor = useCallback(
    (code: string) => {
      const applyFindMarks = (html: string) => {
        if (!findOpen || findMatchList.length === 0 || findQueryError) return html
        return decorateHighlightedHtmlWithFindMarks(html, code, findMatchList, findMatchIndex)
      }

      if (usePlainTextEditorMode) {
        return ''
      }

      if (shouldUseLightweightEditorHighlight) {
        if (findOpen && findMatchList.length > 0 && !findQueryError) {
          return renderSourceWithFindMarks(code, findMatchList, findMatchIndex)
        }
        return escapeHtml(code)
      }

      try {
        return applyFindMarks(Prism.highlight(code, Prism.languages.markdown, 'markdown'))
      } catch {
        return applyFindMarks(escapeHtml(code))
      }
    },
    [
      findMatchIndex,
      findMatchList,
      findOpen,
      findQueryError,
      shouldUseLightweightEditorHighlight,
      usePlainTextEditorMode,
    ]
  )

  useEffect(() => {
    if (!findOpen) return
    setFindMatchIndex((previous) => {
      if (findMatchList.length === 0) return -1
      if (previous >= 0 && previous < findMatchList.length) return previous
      return 0
    })
  }, [findMatchList, findOpen])

  useLayoutEffect(() => {
    const previewEl = livePreviewRef.current
    const clearHighlights = () => {
      if (typeof CSS === 'undefined' || !('highlights' in CSS)) return
      const highlights = (
        CSS as typeof CSS & {
          highlights?: { delete: (name: string) => void }
        }
      ).highlights
      highlights?.delete('description-find-match')
      highlights?.delete('description-find-match-current')
    }

    if (
      !findOpen ||
      !previewMode ||
      !previewEl ||
      findMatchList.length === 0 ||
      findQueryError ||
      typeof CSS === 'undefined' ||
      !('highlights' in CSS) ||
      typeof Highlight === 'undefined'
    ) {
      clearHighlights()
      return clearHighlights
    }

    const { text, nodes } = collectPreviewTextNodes(previewEl)
    const previewRanges = mapSourceMatchesToPreviewText(localValue, text, findMatchList)
    const domRanges = createDomRangesForPreviewText(nodes, previewRanges)
    const otherRanges = domRanges.filter((_, index) => index !== findMatchIndex)
    const currentRange =
      findMatchIndex >= 0 && findMatchIndex < domRanges.length ? [domRanges[findMatchIndex]] : []

    const highlights = (
      CSS as typeof CSS & {
        highlights: {
          set: (name: string, value: Highlight) => void
          delete: (name: string) => void
        }
      }
    ).highlights
    highlights.set('description-find-match', new Highlight(...otherRanges))
    highlights.set('description-find-match-current', new Highlight(...currentRange))

    return clearHighlights
  }, [
    findMatchIndex,
    findMatchList,
    findOpen,
    findQueryError,
    localValue,
    previewMode,
    previewValue,
  ])

  const selectEditorRange = useCallback(
    (
      start: number,
      end: number,
      options?: {
        readonly focusEditor?: boolean
        readonly restoreFindFocus?: 'find' | 'replace'
      }
    ) => {
      const input = getEditorTextInputElement()
      if (!input) return

      const clampedStart = Math.max(0, Math.min(start, input.value.length))
      const clampedEnd = Math.max(clampedStart, Math.min(end, input.value.length))
      const shouldFocusEditor = options?.focusEditor !== false

      if (shouldFocusEditor) {
        input.focus()
      }
      input.setSelectionRange(clampedStart, clampedEnd)
      setCursorOffset(clampedStart)
      setCursorSyncIntent()

      const line = input.value.slice(0, clampedStart).split('\n').length
      const computed = window.getComputedStyle(input)
      const parsedLineHeight = Number.parseFloat(computed.lineHeight)
      const fallbackLineHeight = Number.parseFloat(computed.fontSize) * 1.5
      const lineHeight = Number.isFinite(parsedLineHeight)
        ? parsedLineHeight
        : Number.isFinite(fallbackLineHeight)
          ? fallbackLineHeight
          : 18
      const nextScrollTop = Math.max(0, (line - 1) * lineHeight - input.clientHeight * 0.35)
      // Mark as programmatic so the editor scroll listener does not flip to scroll-led sync
      // and fight the intentional cursor-led reveal of the match.
      pendingSynchronizedScrollRef.current = { pane: 'editor', scrollTop: nextScrollTop }
      input.scrollTop = nextScrollTop
      scheduleEditorOverlayScrollSync()

      if (options?.restoreFindFocus) {
        window.requestAnimationFrame(() => {
          const target =
            options.restoreFindFocus === 'replace' ? replaceInputRef.current : findInputRef.current
          target?.focus()
        })
      }
    },
    [getEditorTextInputElement, scheduleEditorOverlayScrollSync, setCursorSyncIntent]
  )

  const revealFindMatch = useCallback(
    (
      index: number,
      options?: {
        readonly focusEditor?: boolean
        readonly restoreFindFocus?: 'find' | 'replace'
      }
    ) => {
      const match = findMatchList[index]
      if (!match) return
      setFindMatchIndex(index)
      selectEditorRange(match.start, match.end, {
        // Default: keep the find field focused while stepping matches so typing the query
        // is not interrupted, and so preview sync is not bounced by editor blur/focus churn.
        focusEditor: options?.focusEditor === true,
        restoreFindFocus: options?.restoreFindFocus,
      })
    },
    [findMatchList, selectEditorRange]
  )

  const closeFindBar = useCallback(() => {
    setFindOpen(false)
    setReplaceOpen(false)
    setFindMatchIndex(-1)
    getEditorTextInputElement()?.focus()
  }, [getEditorTextInputElement])

  const openFindBar = useCallback(
    (options?: { replace?: boolean }) => {
      const input = getEditorTextInputElement()
      const selected =
        input && input.selectionStart !== input.selectionEnd
          ? input.value.slice(input.selectionStart, input.selectionEnd)
          : ''
      const seedQuery =
        selected && selected.length <= 200 && !selected.includes('\n') ? selected : findQuery

      if (seedQuery !== findQuery) {
        setFindQuery(seedQuery)
      }

      const matches = findMatches(localValue, seedQuery, {
        caseSensitive: findCaseSensitive,
        regex: findRegex,
      })
      const from = input?.selectionStart ?? cursorOffset
      const nextIndex = findAdjacentMatchIndex(matches, from, 1)

      setFindOpen(true)
      setReplaceOpen(options?.replace === true)
      setFindMatchIndex(nextIndex)

      window.requestAnimationFrame(() => {
        if (nextIndex >= 0 && matches[nextIndex]) {
          selectEditorRange(matches[nextIndex].start, matches[nextIndex].end, {
            focusEditor: false,
            restoreFindFocus: options?.replace ? 'replace' : 'find',
          })
          return
        }
        const focusTarget = options?.replace ? replaceInputRef.current : findInputRef.current
        focusTarget?.focus()
        focusTarget?.select()
      })
    },
    [
      cursorOffset,
      findCaseSensitive,
      findQuery,
      findRegex,
      getEditorTextInputElement,
      localValue,
      selectEditorRange,
    ]
  )

  const openFindBarRef = useRef(openFindBar)
  openFindBarRef.current = openFindBar

  useEffect(() => {
    const handleFindRequest = (event: Event) => {
      if (!isDescriptionFindRequestEvent(event)) return
      openFindBarRef.current({ replace: event.detail?.replace === true })
    }
    window.addEventListener(DESCRIPTION_FIND_REQUEST_EVENT, handleFindRequest)
    return () => {
      window.removeEventListener(DESCRIPTION_FIND_REQUEST_EVENT, handleFindRequest)
    }
  }, [])

  const goToAdjacentFindMatch = useCallback(
    (
      direction: 1 | -1,
      options?: {
        readonly focusEditor?: boolean
        readonly restoreFindFocus?: 'find' | 'replace'
      }
    ) => {
      if (findMatchList.length === 0) {
        setFindMatchIndex(-1)
        return
      }

      const current = findMatchIndex >= 0 ? findMatchList[findMatchIndex] : undefined
      const from = current
        ? direction === 1
          ? current.end
          : current.start
        : (getEditorTextInputElement()?.selectionStart ?? cursorOffset)
      revealFindMatch(findAdjacentMatchIndex(findMatchList, from, direction), options)
    },
    [cursorOffset, findMatchIndex, findMatchList, getEditorTextInputElement, revealFindMatch]
  )

  const replaceCurrentFindMatch = useCallback(() => {
    const match = findMatchIndex >= 0 ? findMatchList[findMatchIndex] : undefined
    if (!match) {
      goToAdjacentFindMatch(1, { restoreFindFocus: replaceOpen ? 'replace' : 'find' })
      return
    }

    const { nextValue, nextCaret } = replaceMatchAt(localValue, match, replaceQuery, {
      caseSensitive: findCaseSensitive,
      regex: findRegex,
      query: findQuery,
    })
    handleChange(nextValue)

    const nextMatches = findMatches(nextValue, findQuery, {
      caseSensitive: findCaseSensitive,
      regex: findRegex,
    })
    const nextIndex =
      nextMatches.length === 0 ? -1 : Math.min(findMatchIndex, nextMatches.length - 1)

    setFindMatchIndex(nextIndex)
    window.requestAnimationFrame(() => {
      if (nextIndex >= 0 && nextMatches[nextIndex]) {
        selectEditorRange(nextMatches[nextIndex].start, nextMatches[nextIndex].end, {
          focusEditor: false,
          restoreFindFocus: replaceOpen ? 'replace' : 'find',
        })
      } else {
        selectEditorRange(nextCaret, nextCaret, {
          focusEditor: false,
          restoreFindFocus: replaceOpen ? 'replace' : 'find',
        })
      }
    })
  }, [
    findCaseSensitive,
    findMatchIndex,
    findMatchList,
    findQuery,
    findRegex,
    goToAdjacentFindMatch,
    handleChange,
    localValue,
    replaceOpen,
    replaceQuery,
    selectEditorRange,
  ])

  const replaceAllFindMatches = useCallback(() => {
    const { nextValue, count } = replaceAllMatches(localValue, findQuery, replaceQuery, {
      caseSensitive: findCaseSensitive,
      regex: findRegex,
    })
    if (count === 0) return

    handleChange(nextValue)
    setFindMatchIndex(-1)
    window.requestAnimationFrame(() => {
      selectEditorRange(0, 0, {
        focusEditor: false,
        restoreFindFocus: replaceOpen ? 'replace' : 'find',
      })
    })
  }, [
    findCaseSensitive,
    findQuery,
    findRegex,
    handleChange,
    localValue,
    replaceOpen,
    replaceQuery,
    selectEditorRange,
  ])

  const handleFindQueryChange = useCallback(
    (nextQuery: string) => {
      setFindQuery(nextQuery)
      const matches = findMatches(localValue, nextQuery, {
        caseSensitive: findCaseSensitive,
        regex: findRegex,
      })
      const from = getEditorTextInputElement()?.selectionStart ?? cursorOffset
      const nextIndex = findAdjacentMatchIndex(matches, from, 1)
      setFindMatchIndex(nextIndex)
      if (nextIndex >= 0 && matches[nextIndex]) {
        selectEditorRange(matches[nextIndex].start, matches[nextIndex].end, {
          focusEditor: false,
          restoreFindFocus: 'find',
        })
      }
    },
    [
      cursorOffset,
      findCaseSensitive,
      findRegex,
      getEditorTextInputElement,
      localValue,
      selectEditorRange,
    ]
  )

  const handleFindBarKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeFindBar()
        return
      }

      if (event.key === 'Enter') {
        event.preventDefault()
        if (replaceOpen && event.currentTarget === replaceInputRef.current) {
          if (event.shiftKey) {
            replaceAllFindMatches()
          } else {
            replaceCurrentFindMatch()
          }
          return
        }
        goToAdjacentFindMatch(event.shiftKey ? -1 : 1, {
          restoreFindFocus: event.currentTarget === replaceInputRef.current ? 'replace' : 'find',
        })
        return
      }

      if (isFindShortcut(event)) {
        event.preventDefault()
        findInputRef.current?.focus()
        findInputRef.current?.select()
        return
      }

      if (isReplaceShortcut(event)) {
        event.preventDefault()
        setReplaceOpen(true)
        window.requestAnimationFrame(() => {
          replaceInputRef.current?.focus()
          replaceInputRef.current?.select()
        })
      }
    },
    [
      closeFindBar,
      goToAdjacentFindMatch,
      replaceAllFindMatches,
      replaceCurrentFindMatch,
      replaceOpen,
    ]
  )

  const handleEditorKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (isFindShortcut(event)) {
        event.preventDefault()
        openFindBar()
        return
      }

      if (isReplaceShortcut(event)) {
        event.preventDefault()
        openFindBar({ replace: true })
        return
      }

      if (event.key === 'Escape' && findOpen) {
        event.preventDefault()
        closeFindBar()
        return
      }

      if (event.key === 'F3') {
        event.preventDefault()
        if (!findOpen) {
          openFindBar()
          return
        }
        goToAdjacentFindMatch(event.shiftKey ? -1 : 1, { focusEditor: true })
        return
      }

      const navigation = detectHistoryNavigation(
        {
          keyCode: event.keyCode,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
        },
        EDITOR_PLATFORM
      )

      const target = event.currentTarget
      historyNavigationRevisionRef.current =
        navigation && target instanceof HTMLTextAreaElement
          ? { value: target.value, caret: target.selectionStart }
          : null
      if (!navigation) pendingHistoryCaretRef.current = null
    },
    [closeFindBar, findOpen, goToAdjacentFindMatch, openFindBar]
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
    (editorScrollElement: Element, cursorLine: number, offset: number) => {
      if (!(editorScrollElement instanceof HTMLElement)) return 0

      const preLayer = editorWrapperRef.current?.querySelector<HTMLElement>('.code-editor pre')
      const caretTop = preLayer ? getTextOffsetClientTop(preLayer, localValue, offset) : null
      if (caretTop !== null) {
        const editorRect = editorScrollElement.getBoundingClientRect()
        const cursorY = caretTop - editorRect.top
        const ratio = cursorY / Math.max(1, editorScrollElement.clientHeight)
        return Math.max(0, Math.min(1, ratio))
      }

      const lineHeight = getEditorLineHeight(editorScrollElement)
      const cursorY = Math.max(0, (cursorLine - 1) * lineHeight - editorScrollElement.scrollTop)
      const ratio = cursorY / Math.max(1, editorScrollElement.clientHeight)
      return Math.max(0, Math.min(1, ratio))
    },
    [getEditorLineHeight, localValue]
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

  const setSynchronizedScroll = useCallback(
    (pane: SynchronizedScrollPane, element: Element, scrollTop: number) => {
      pendingSynchronizedScrollRef.current = { pane, scrollTop }
      element.scrollTop = scrollTop
    },
    []
  )

  const consumeSynchronizedScroll = useCallback(
    (pane: SynchronizedScrollPane, scrollTop: number): boolean => {
      const pending = pendingSynchronizedScrollRef.current
      if (!pending || pending.pane !== pane) return false

      pendingSynchronizedScrollRef.current = null
      return Math.abs(pending.scrollTop - scrollTop) <= 1
    },
    []
  )

  // Stage two: the preview renders behind the editor, so it is re-anchored to the block it was
  // showing once its own render catches up with the edit.
  useLayoutEffect(() => {
    const pending = pendingPreviewEditRef.current
    if (!pending || !pending.editorRestored) return
    if (previewValue !== pending.nextValue) return
    pendingPreviewEditRef.current = null

    const previewElement = livePreviewRef.current
    if (!previewElement || !pending.previewAnchor) return

    const nextScrollTop = resolvePreviewScrollTopForAnchor(previewElement, pending.previewAnchor)
    if (nextScrollTop === null) return
    if (Math.abs(previewElement.scrollTop - nextScrollTop) <= 1) return
    setSynchronizedScroll('preview', previewElement, nextScrollTop)
  }, [previewValue, setSynchronizedScroll])

  const getMarkdownScrollAnchors = useCallback(
    (editor: HTMLElement, preview: HTMLElement): readonly MarkdownScrollAnchor[] => {
      if (localValue !== previewValue) return []

      const highlightLayer =
        editorWrapperRef.current?.querySelector<HTMLElement>('.code-editor pre')
      if (!highlightLayer) return []

      const cached = scrollAnchorCacheRef.current
      if (
        cached?.markdown === localValue &&
        cached.renderedMarkdown === renderedMarkdown &&
        cached.highlightLayer === highlightLayer &&
        cached.editorScrollHeight === editor.scrollHeight &&
        cached.editorClientHeight === editor.clientHeight &&
        cached.editorClientWidth === editor.clientWidth &&
        cached.previewScrollHeight === preview.scrollHeight &&
        cached.previewClientHeight === preview.clientHeight &&
        cached.previewClientWidth === preview.clientWidth
      ) {
        return cached.anchors
      }

      syncEditorOverlayScroll()
      const anchors = measureMarkdownScrollAnchors(editor, highlightLayer, preview, localValue)
      scrollAnchorCacheRef.current = {
        markdown: localValue,
        renderedMarkdown,
        highlightLayer,
        editorScrollHeight: editor.scrollHeight,
        editorClientHeight: editor.clientHeight,
        editorClientWidth: editor.clientWidth,
        previewScrollHeight: preview.scrollHeight,
        previewClientHeight: preview.clientHeight,
        previewClientWidth: preview.clientWidth,
        anchors,
      }
      return anchors
    },
    [localValue, previewValue, renderedMarkdown, syncEditorOverlayScroll]
  )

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
      syncEditorOverlayScroll()
      const cursorViewportRatio = getEditorCursorViewportRatio(
        editorScrollElement,
        cursorLine,
        cursorOffset
      )
      const totalLines = Math.max(1, localValueLineCount)
      const lineRatio =
        totalLines <= 1 ? 0 : Math.max(0, Math.min(1, (cursorLine - 1) / (totalLines - 1)))

      const lineAnchorY = getLineAlignedAnchorY(previewEl, cursorLine)
      if (lineAnchorY !== null && previewHasLayout) {
        const target = lineAnchorY - cursorViewportRatio * previewEl.clientHeight
        const nextScrollTop = Math.max(0, Math.min(previewScrollable, target))
        if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
          setSynchronizedScroll('preview', previewEl, nextScrollTop)
        }
        return true
      }

      const nextScrollTop = lineRatio * previewScrollable
      if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
        setSynchronizedScroll('preview', previewEl, nextScrollTop)
      }
      return true
    }

    const applyScrollSync = (): boolean => {
      if (editorScrollable <= 0) return false
      const anchors =
        editorScrollElement instanceof HTMLElement
          ? getMarkdownScrollAnchors(editorScrollElement, previewEl)
          : []
      const nextScrollTop =
        anchors.length > 0
          ? mapEditorScrollTopToPreview(anchors, editorScrollElement.scrollTop)
          : (editorScrollElement.scrollTop / editorScrollable) * previewScrollable
      if (Math.abs(previewEl.scrollTop - nextScrollTop) > 1) {
        setSynchronizedScroll('preview', previewEl, nextScrollTop)
      }
      return true
    }

    if (editorScrollable <= 0) {
      if (!isEditorFocused && !findOpen) return
      void applyCursorSync()
      return
    }

    // Find bar keeps the textarea blurred, but match navigation still arms cursor intent so
    // the preview should follow the active match rather than falling back to scroll sync.
    const followCursor = (isEditorFocused || findOpen) && syncModeRef.current === 'cursor'

    if (!isEditorFocused && !findOpen) {
      void applyScrollSync()
      return
    }

    if (followCursor) {
      if (applyCursorSync()) return
      void applyScrollSync()
      return
    }

    if (applyScrollSync()) return
    void applyCursorSync()
  }, [
    cursorOffset,
    findOpen,
    getEditorCursorViewportRatio,
    getEditorScrollElement,
    getLineAlignedAnchorY,
    getMarkdownScrollAnchors,
    isEditorFocused,
    localValueLineCount,
    localValue,
    previewMode,
    setSynchronizedScroll,
    syncEditorOverlayScroll,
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
      pendingSynchronizedScrollRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!previewMode) return

    const editorScrollElement = getEditorScrollElement()
    if (!editorScrollElement) return

    const handleScroll = () => {
      if (consumeSynchronizedScroll('editor', editorScrollElement.scrollTop)) return
      const cursorIntentIsActive =
        syncModeRef.current === 'cursor' &&
        Date.now() - lastSyncIntentAtRef.current <= SYNC_MODE_HYSTERESIS_MS
      if (!cursorIntentIsActive) {
        setScrollSyncIntent()
      }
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
    consumeSynchronizedScroll,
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
      if (consumeSynchronizedScroll('preview', previewEl.scrollTop)) return
      setScrollSyncIntent()

      const previewScrollable = previewEl.scrollHeight - previewEl.clientHeight
      const editorScrollable = editorScrollElement.scrollHeight - editorScrollElement.clientHeight
      if (previewScrollable <= 0 || editorScrollable <= 0) return

      const anchors =
        editorScrollElement instanceof HTMLElement
          ? getMarkdownScrollAnchors(editorScrollElement, previewEl)
          : []
      const nextScrollTop =
        anchors.length > 0
          ? mapPreviewScrollTopToEditor(anchors, previewEl.scrollTop)
          : (previewEl.scrollTop / previewScrollable) * editorScrollable
      if (Math.abs(editorScrollElement.scrollTop - nextScrollTop) <= 1) return

      setSynchronizedScroll('editor', editorScrollElement, nextScrollTop)
      if (!usePlainTextEditorMode) {
        scheduleEditorOverlayScrollSync()
      }
    }

    previewEl.addEventListener('scroll', handlePreviewScroll, { passive: true })
    return () => {
      previewEl.removeEventListener('scroll', handlePreviewScroll)
    }
  }, [
    consumeSynchronizedScroll,
    getEditorScrollElement,
    getMarkdownScrollAnchors,
    previewMode,
    previewEditorSide,
    scheduleEditorOverlayScrollSync,
    setScrollSyncIntent,
    setSynchronizedScroll,
    usePlainTextEditorMode,
  ])

  useEffect(() => {
    if (!previewMode) return
    scheduleSyncPreviewScroll()
  }, [cursorOffset, isEditorFocused, previewMode, previewValue, scheduleSyncPreviewScroll])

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
              onFocus={handleEditorFocus}
              onBlur={handleBlur}
              onKeyDown={handleEditorKeyDown}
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
              captureHistoryCaret(nextValue)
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
            onFocus={handleEditorFocus}
            onBlur={handleBlur}
            onKeyDown={handleEditorKeyDown}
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
      {previewAssessment && !previewAssessment.supported ? (
        <MarkdownPreviewLimitNotice assessment={previewAssessment} />
      ) : isRawMermaidDocument ? (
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
          <MarkdownPreviewContent
            markdown={renderedMarkdown}
            components={markdownComponents ?? undefined}
          />
        </div>
      )}
    </div>
  )

  return (
    <div className="form-group description-group">
      <div className="description-header">
        <label>Description</label>
        <div className="description-header-actions">
          <button
            type="button"
            className="description-header-action"
            onClick={() => {
              if (findOpen) {
                closeFindBar()
                return
              }
              openFindBar()
            }}
            title="Find and replace in description (⌘/Ctrl+F)"
            aria-label="Find and replace in description"
            aria-pressed={findOpen}
          >
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            Find
          </button>
          <button
            type="button"
            className="description-header-action"
            onClick={() => {
              void handleCopyAllContent()
            }}
            title={
              copyContentStatus === 'failed'
                ? 'Could not copy description. Check clipboard permissions.'
                : 'Copy all description content'
            }
            aria-label="Copy all description content"
          >
            <i
              className={`fa-solid ${copyContentStatus === 'copied' ? 'fa-check' : copyContentStatus === 'failed' ? 'fa-triangle-exclamation' : 'fa-copy'}`}
              aria-hidden="true"
            />
            {copyContentStatus === 'copied'
              ? 'Copied'
              : copyContentStatus === 'failed'
                ? 'Copy failed'
                : 'Copy'}
          </button>
          {onOpenDetails && (
            <button
              type="button"
              className="description-header-action"
              onClick={onOpenDetails}
              title="Open in full screen modal"
              aria-label="Open description preview"
            >
              <i className="fa-solid fa-expand" aria-hidden="true" />
              Preview
            </button>
          )}
        </div>
      </div>
      {copyContentStatus !== 'idle' && (
        <span className="description-copy-status" role="status" aria-live="polite">
          {copyContentStatus === 'copied'
            ? 'Description copied to clipboard'
            : 'Could not copy description to clipboard'}
        </span>
      )}

      {findOpen && (
        <div className="description-find-bar" role="search" aria-label="Find in description">
          <div className="description-find-bar-row">
            <input
              ref={findInputRef}
              type="search"
              className={`description-find-input${findQueryError ? ' is-invalid' : ''}`}
              value={findQuery}
              onChange={(event) => handleFindQueryChange(event.target.value)}
              onKeyDown={handleFindBarKeyDown}
              placeholder={findRegex ? 'Find (regex)' : 'Find'}
              aria-label="Find"
              aria-invalid={findQueryError ? true : undefined}
              title={findQueryError ?? undefined}
              autoComplete="off"
              spellCheck={false}
            />
            <span className="description-find-count" aria-live="polite">
              {findQueryError
                ? 'Invalid regex'
                : findQuery
                  ? findMatchList.length === 0
                    ? 'No results'
                    : findMatchIndex < 0
                      ? `${findMatchList.length} matches`
                      : `${findMatchIndex + 1} of ${findMatchList.length}`
                  : 'Type to search'}
            </span>
            <div className="description-find-actions">
              <button
                type="button"
                className={`description-find-toggle${findCaseSensitive ? ' is-active' : ''}`}
                onClick={() => setFindCaseSensitive((previous) => !previous)}
                title="Match case"
                aria-label="Match case"
                aria-pressed={findCaseSensitive}
              >
                Aa
              </button>
              <button
                type="button"
                className={`description-find-toggle${findRegex ? ' is-active' : ''}`}
                onClick={() => setFindRegex((previous) => !previous)}
                title="Use regular expression"
                aria-label="Use regular expression"
                aria-pressed={findRegex}
              >
                .*
              </button>
              <button
                type="button"
                className="description-find-action"
                onClick={() => goToAdjacentFindMatch(-1, { restoreFindFocus: 'find' })}
                disabled={findMatchList.length === 0}
                title="Previous match"
                aria-label="Previous match"
              >
                <i className="fa-solid fa-chevron-up" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="description-find-action"
                onClick={() => goToAdjacentFindMatch(1, { restoreFindFocus: 'find' })}
                disabled={findMatchList.length === 0}
                title="Next match"
                aria-label="Next match"
              >
                <i className="fa-solid fa-chevron-down" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`description-find-text-toggle${replaceOpen ? ' is-active' : ''}`}
                onClick={() => {
                  setReplaceOpen((previous) => {
                    const next = !previous
                    if (next) {
                      window.requestAnimationFrame(() => replaceInputRef.current?.focus())
                    }
                    return next
                  })
                }}
                title="Show replace"
                aria-label="Show replace"
                aria-pressed={replaceOpen}
              >
                Replace
              </button>
              <button
                type="button"
                className="description-find-action"
                onClick={closeFindBar}
                title="Close find"
                aria-label="Close find"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>
          </div>
          {replaceOpen && (
            <div className="description-find-bar-row">
              <input
                ref={replaceInputRef}
                type="text"
                className="description-find-input"
                value={replaceQuery}
                onChange={(event) => setReplaceQuery(event.target.value)}
                onKeyDown={handleFindBarKeyDown}
                placeholder="Replace"
                aria-label="Replace"
                autoComplete="off"
                spellCheck={false}
              />
              <div className="description-find-actions">
                <button
                  type="button"
                  className="description-find-text-action"
                  onClick={replaceCurrentFindMatch}
                  disabled={!findQuery || Boolean(findQueryError) || findMatchList.length === 0}
                >
                  Replace
                </button>
                <button
                  type="button"
                  className="description-find-text-action"
                  onClick={replaceAllFindMatches}
                  disabled={!findQuery || Boolean(findQueryError) || findMatchList.length === 0}
                >
                  Replace all
                </button>
              </div>
            </div>
          )}
        </div>
      )}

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
          {/* Pane order stays fixed and the sides are swapped with flex `order`. Reordering these
              children instead rebuilds both subtrees, which discards the caret, focus, and the
              scroll position of whichever pane lands in the other slot. */}
          {editorPane}
          {livePreviewPane}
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
