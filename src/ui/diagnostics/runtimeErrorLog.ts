export type RuntimeErrorKind = 'error' | 'unhandledrejection' | 'session-abort'

export interface RuntimeLifecycleEvent {
  event: string
  at: number
  visibilityState?: string
  online?: boolean
  persisted?: boolean
}

export interface RuntimeErrorDetails {
  sessionId?: string
  navigationType?: string
  wasDiscarded?: boolean
  visibilityState?: string
  online?: boolean
  previousSessionId?: string
  previousStartedAt?: number
  previousLastHeartbeat?: number
  previousHeartbeatGapMs?: number
  likelyCause?: string
  previousTrail?: RuntimeLifecycleEvent[]
  [key: string]: unknown
}

export interface RuntimeErrorEntry {
  id: string
  kind: RuntimeErrorKind
  message: string
  timestamp: number
  stack?: string
  source?: string
  line?: number
  column?: number
  url?: string
  userAgent?: string
  details?: RuntimeErrorDetails
}

interface RuntimeSessionState {
  sessionId: string
  startedAt: number
  lastHeartbeat: number
  cleanExit: boolean
  trail: RuntimeLifecycleEvent[]
}

const RUNTIME_ERROR_LOG_KEY = 'diagram-manager.runtime-errors.v1'
const RUNTIME_SESSION_KEY = 'diagram-manager.runtime-session.v1'
const RUNTIME_ERROR_LOG_LIMIT = 120
const HEARTBEAT_MS = 15000
const ABANDONED_SESSION_WINDOW_MS = 15 * 60 * 1000
const SESSION_TRAIL_LIMIT = 40
const UNKNOWN_ABORT_MIN_HEARTBEAT_GAP_MS = HEARTBEAT_MS * 2

export const RUNTIME_ERROR_LOG_UPDATED_EVENT = 'diagram-runtime-error-log-updated'

type DiagramWindow = Window & {
  __diagramRuntimeInstrumentationInstalled?: boolean
}

function now(): number {
  return Date.now()
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `runtime_${now()}_${Math.random().toString(36).slice(2)}`
}

function safeStringify(value: unknown): string {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function getNavigationDetails(): Pick<RuntimeErrorDetails, 'navigationType' | 'wasDiscarded'> {
  const details: Pick<RuntimeErrorDetails, 'navigationType' | 'wasDiscarded'> = {}

  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const navigationEntry = performance.getEntriesByType('navigation')[0]
    if (
      navigationEntry &&
      'type' in navigationEntry &&
      typeof (navigationEntry as PerformanceNavigationTiming).type === 'string'
    ) {
      details.navigationType = (navigationEntry as PerformanceNavigationTiming).type
    }
  }

  if (typeof document !== 'undefined') {
    const discardAwareDocument = document as Document & { wasDiscarded?: boolean }
    if (typeof discardAwareDocument.wasDiscarded === 'boolean') {
      details.wasDiscarded = discardAwareDocument.wasDiscarded
    }
  }

  return details
}

type AbortCauseContext = {
  previousHeartbeatGapMs: number
  navigationType?: string
  wasDiscarded?: boolean
}

function inferAbortCause(previousSession: RuntimeSessionState, context: AbortCauseContext): string {
  const lastEvent = previousSession.trail.at(-1)?.event

  if (context.wasDiscarded) {
    return 'tab-discarded-by-browser'
  }

  if (lastEvent === 'beforeunload' || lastEvent === 'pagehide') {
    return 'unexpected-close-during-navigation'
  }
  if (lastEvent === 'visibility:hidden' || lastEvent === 'freeze') {
    return 'likely-background-kill-or-crash'
  }
  if (
    lastEvent === 'visibility:visible' ||
    lastEvent === 'resume' ||
    lastEvent === 'pageshow' ||
    lastEvent === 'session-start'
  ) {
    return 'foreground-crash-or-force-close'
  }
  if (lastEvent === 'offline') {
    return 'terminated-while-offline'
  }

  if (context.navigationType === 'reload' && context.previousHeartbeatGapMs < HEARTBEAT_MS * 2) {
    return 'foreground-crash-or-force-close'
  }

  return 'unknown'
}

function shouldReportSessionAbort(likelyCause: string, context: AbortCauseContext): boolean {
  if (likelyCause !== 'unknown') {
    return true
  }

  return context.previousHeartbeatGapMs >= UNKNOWN_ABORT_MIN_HEARTBEAT_GAP_MS
}

function isRuntimeLifecycleEvent(value: unknown): value is RuntimeLifecycleEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as RuntimeLifecycleEvent).event === 'string' &&
    typeof (value as RuntimeLifecycleEvent).at === 'number'
  )
}

function readSessionState(): RuntimeSessionState | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(RUNTIME_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<RuntimeSessionState>
    if (
      typeof parsed.sessionId !== 'string' ||
      typeof parsed.startedAt !== 'number' ||
      typeof parsed.lastHeartbeat !== 'number' ||
      typeof parsed.cleanExit !== 'boolean'
    ) {
      return null
    }
    const trail =
      Array.isArray(parsed.trail) && parsed.trail.every(isRuntimeLifecycleEvent) ? parsed.trail : []

    return {
      sessionId: parsed.sessionId,
      startedAt: parsed.startedAt,
      lastHeartbeat: parsed.lastHeartbeat,
      cleanExit: parsed.cleanExit,
      trail,
    }
  } catch {
    return null
  }
}

function writeSessionState(state: RuntimeSessionState): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(RUNTIME_SESSION_KEY, JSON.stringify(state))
  } catch {
    // Ignore localStorage failures.
  }
}

function emitLogUpdated(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(RUNTIME_ERROR_LOG_UPDATED_EVENT))
}

export function getRuntimeErrorLog(): RuntimeErrorEntry[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(RUNTIME_ERROR_LOG_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (entry): entry is RuntimeErrorEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as RuntimeErrorEntry).id === 'string' &&
        typeof (entry as RuntimeErrorEntry).kind === 'string' &&
        typeof (entry as RuntimeErrorEntry).message === 'string' &&
        typeof (entry as RuntimeErrorEntry).timestamp === 'number'
    )
  } catch {
    return []
  }
}

export function clearRuntimeErrorLog(): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.removeItem(RUNTIME_ERROR_LOG_KEY)
  } catch {
    // Ignore localStorage failures.
  }
  emitLogUpdated()
}

export function appendRuntimeErrorLogEntry(
  error: Omit<RuntimeErrorEntry, 'id' | 'timestamp' | 'userAgent' | 'url'> & {
    timestamp?: number
  }
): void {
  const entry: RuntimeErrorEntry = {
    ...error,
    id: createId(),
    timestamp: error.timestamp ?? now(),
    url: typeof window !== 'undefined' ? window.location.href : undefined,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
  }

  const current = getRuntimeErrorLog()
  const next = [...current, entry].slice(-RUNTIME_ERROR_LOG_LIMIT)
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(RUNTIME_ERROR_LOG_KEY, JSON.stringify(next))
    } catch {
      // Ignore localStorage failures.
    }
  }
  emitLogUpdated()
}

function toSessionAbortMessage(previousSession: RuntimeSessionState, currentTime: number): string {
  const started = new Date(previousSession.startedAt).toLocaleString()
  const gapMs = Math.max(0, currentTime - previousSession.lastHeartbeat)
  const gapSeconds = Math.round(gapMs / 1000)
  const lastEvent = previousSession.trail.at(-1)?.event
  const lastEventSuffix = lastEvent ? ` Last lifecycle event: ${lastEvent}.` : ''
  return `Previous session likely terminated unexpectedly (started ${started}; last heartbeat ${gapSeconds}s before this load). This can indicate a crash, OS tab kill, or forced close.${lastEventSuffix}`
}

export function installRuntimeErrorInstrumentation(): () => void {
  if (typeof window === 'undefined') return () => {}

  const typedWindow = window as DiagramWindow
  if (typedWindow.__diagramRuntimeInstrumentationInstalled) return () => {}
  typedWindow.__diagramRuntimeInstrumentationInstalled = true

  const previousSession = readSessionState()
  const currentTime = now()
  const navigationDetails = getNavigationDetails()

  if (
    previousSession &&
    !previousSession.cleanExit &&
    currentTime - previousSession.lastHeartbeat <= ABANDONED_SESSION_WINDOW_MS
  ) {
    const previousHeartbeatGapMs = Math.max(0, currentTime - previousSession.lastHeartbeat)
    const likelyCause = inferAbortCause(previousSession, {
      previousHeartbeatGapMs,
      navigationType: navigationDetails.navigationType,
      wasDiscarded: navigationDetails.wasDiscarded,
    })
    if (
      shouldReportSessionAbort(likelyCause, {
        previousHeartbeatGapMs,
        navigationType: navigationDetails.navigationType,
        wasDiscarded: navigationDetails.wasDiscarded,
      })
    ) {
      appendRuntimeErrorLogEntry({
        kind: 'session-abort',
        message: toSessionAbortMessage(previousSession, currentTime),
        source: 'session',
        timestamp: currentTime,
        details: {
          ...navigationDetails,
          previousSessionId: previousSession.sessionId,
          previousStartedAt: previousSession.startedAt,
          previousLastHeartbeat: previousSession.lastHeartbeat,
          previousHeartbeatGapMs,
          likelyCause,
          previousTrail: previousSession.trail,
        },
      })
    }
  }

  const sessionState: RuntimeSessionState = {
    sessionId: createId(),
    startedAt: currentTime,
    lastHeartbeat: currentTime,
    cleanExit: false,
    trail: [],
  }
  writeSessionState(sessionState)

  const appendLifecycleEvent = (
    event: string,
    options?: Pick<RuntimeLifecycleEvent, 'persisted' | 'visibilityState' | 'online'>
  ) => {
    const state = readSessionState()
    if (!state || state.sessionId !== sessionState.sessionId) return
    const trailEntry: RuntimeLifecycleEvent = {
      event,
      at: now(),
      visibilityState: options?.visibilityState ?? document.visibilityState,
      online: options?.online ?? navigator.onLine,
      persisted: options?.persisted,
    }
    writeSessionState({
      ...state,
      trail: [...state.trail, trailEntry].slice(-SESSION_TRAIL_LIMIT),
      lastHeartbeat: trailEntry.at,
    })
  }

  const markSessionState = (cleanExit: boolean, reason: string, persisted?: boolean) => {
    const state = readSessionState()
    if (!state || state.sessionId !== sessionState.sessionId) return
    const trailEntry: RuntimeLifecycleEvent = {
      event: reason,
      at: now(),
      visibilityState: document.visibilityState,
      online: navigator.onLine,
      persisted,
    }
    writeSessionState({
      ...state,
      cleanExit,
      trail: [...state.trail, trailEntry].slice(-SESSION_TRAIL_LIMIT),
      lastHeartbeat: trailEntry.at,
    })
  }

  appendLifecycleEvent('session-start')

  const onWindowError = (event: ErrorEvent) => {
    const error = event.error instanceof Error ? event.error : null
    const target = event.target as HTMLElement | null
    const isResourceError = !event.message && !!target?.tagName
    const message =
      error?.message ||
      event.message ||
      (isResourceError
        ? `Resource failed to load: ${target?.tagName?.toLowerCase()}`
        : 'Unknown error')

    appendRuntimeErrorLogEntry({
      kind: 'error',
      message,
      stack: error?.stack,
      source: event.filename || target?.tagName?.toLowerCase(),
      line: typeof event.lineno === 'number' ? event.lineno : undefined,
      column: typeof event.colno === 'number' ? event.colno : undefined,
      details: {
        ...navigationDetails,
        sessionId: sessionState.sessionId,
        visibilityState: document.visibilityState,
        online: navigator.onLine,
      },
    })
  }

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason: unknown = event.reason
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : `Unhandled promise rejection: ${safeStringify(reason)}`
    const stack = reason instanceof Error ? reason.stack : undefined
    appendRuntimeErrorLogEntry({
      kind: 'unhandledrejection',
      message,
      stack,
      source: 'promise',
      details: {
        ...navigationDetails,
        sessionId: sessionState.sessionId,
        visibilityState: document.visibilityState,
        online: navigator.onLine,
      },
    })
  }

  const heartbeatTimer = window.setInterval(() => {
    const state = readSessionState()
    if (!state || state.sessionId !== sessionState.sessionId) return
    writeSessionState({
      ...state,
      lastHeartbeat: now(),
    })
  }, HEARTBEAT_MS)

  const onBeforeUnload = () => {
    markSessionState(true, 'beforeunload')
  }

  const onPageHide = (event: PageTransitionEvent) => {
    markSessionState(true, 'pagehide', event.persisted)
  }

  const onPageShow = (event: PageTransitionEvent) => {
    appendLifecycleEvent('pageshow', { persisted: event.persisted })
  }

  const onVisibilityChange = () => {
    appendLifecycleEvent(`visibility:${document.visibilityState}`)
  }

  const onOnline = () => {
    appendLifecycleEvent('online', { online: true })
  }

  const onOffline = () => {
    appendLifecycleEvent('offline', { online: false })
  }

  const onFreeze = () => {
    appendLifecycleEvent('freeze')
  }

  const onResume = () => {
    appendLifecycleEvent('resume')
  }

  // Capture phase improves visibility into resource loading failures.
  window.addEventListener('error', onWindowError, true)
  window.addEventListener('unhandledrejection', onUnhandledRejection)
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('freeze', onFreeze as EventListener)
  window.addEventListener('resume', onResume as EventListener)

  return () => {
    window.clearInterval(heartbeatTimer)
    window.removeEventListener('error', onWindowError, true)
    window.removeEventListener('unhandledrejection', onUnhandledRejection)
    window.removeEventListener('beforeunload', onBeforeUnload)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('pageshow', onPageShow)
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('freeze', onFreeze as EventListener)
    window.removeEventListener('resume', onResume as EventListener)
    typedWindow.__diagramRuntimeInstrumentationInstalled = false
    markSessionState(true, 'instrumentation-cleanup')
  }
}

export function __resetRuntimeErrorInstrumentationForTests(): void {
  if (typeof window === 'undefined') return
  const typedWindow = window as DiagramWindow
  typedWindow.__diagramRuntimeInstrumentationInstalled = false
}
