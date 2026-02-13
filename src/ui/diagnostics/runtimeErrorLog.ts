export type RuntimeErrorKind = 'error' | 'unhandledrejection' | 'session-abort'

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
}

interface RuntimeSessionState {
  sessionId: string
  startedAt: number
  lastHeartbeat: number
  cleanExit: boolean
}

const RUNTIME_ERROR_LOG_KEY = 'diagram-manager.runtime-errors.v1'
const RUNTIME_SESSION_KEY = 'diagram-manager.runtime-session.v1'
const RUNTIME_ERROR_LOG_LIMIT = 120
const HEARTBEAT_MS = 15000
const ABANDONED_SESSION_WINDOW_MS = 15 * 60 * 1000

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
    return parsed as RuntimeSessionState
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

function toSessionAbortMessage(previousSession: RuntimeSessionState): string {
  const started = new Date(previousSession.startedAt).toLocaleString()
  return `Previous session likely terminated unexpectedly (started ${started}). This can indicate a crash, OS tab kill, or forced close.`
}

export function installRuntimeErrorInstrumentation(): () => void {
  if (typeof window === 'undefined') return () => {}

  const typedWindow = window as DiagramWindow
  if (typedWindow.__diagramRuntimeInstrumentationInstalled) return () => {}
  typedWindow.__diagramRuntimeInstrumentationInstalled = true

  const previousSession = readSessionState()
  const currentTime = now()
  if (
    previousSession &&
    !previousSession.cleanExit &&
    currentTime - previousSession.lastHeartbeat <= ABANDONED_SESSION_WINDOW_MS
  ) {
    appendRuntimeErrorLogEntry({
      kind: 'session-abort',
      message: toSessionAbortMessage(previousSession),
      source: 'session',
      timestamp: currentTime,
    })
  }

  const sessionState: RuntimeSessionState = {
    sessionId: createId(),
    startedAt: currentTime,
    lastHeartbeat: currentTime,
    cleanExit: false,
  }
  writeSessionState(sessionState)

  const markSessionState = (cleanExit: boolean) => {
    const state = readSessionState()
    if (!state || state.sessionId !== sessionState.sessionId) return
    writeSessionState({
      ...state,
      cleanExit,
      lastHeartbeat: now(),
    })
  }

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
    })
  }

  const heartbeatTimer = window.setInterval(() => {
    markSessionState(false)
  }, HEARTBEAT_MS)

  const onBeforeUnload = () => {
    markSessionState(true)
  }

  const onPageHide = () => {
    markSessionState(true)
  }

  window.addEventListener('error', onWindowError)
  window.addEventListener('unhandledrejection', onUnhandledRejection)
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('pagehide', onPageHide)

  return () => {
    window.clearInterval(heartbeatTimer)
    window.removeEventListener('error', onWindowError)
    window.removeEventListener('unhandledrejection', onUnhandledRejection)
    window.removeEventListener('beforeunload', onBeforeUnload)
    window.removeEventListener('pagehide', onPageHide)
    typedWindow.__diagramRuntimeInstrumentationInstalled = false
    markSessionState(true)
  }
}

export function __resetRuntimeErrorInstrumentationForTests(): void {
  if (typeof window === 'undefined') return
  const typedWindow = window as DiagramWindow
  typedWindow.__diagramRuntimeInstrumentationInstalled = false
}
