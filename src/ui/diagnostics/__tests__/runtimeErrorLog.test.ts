import {
  __resetRuntimeErrorInstrumentationForTests,
  appendRuntimeErrorLogEntry,
  clearRuntimeErrorLog,
  getRuntimeErrorLog,
  installRuntimeErrorInstrumentation,
} from '../runtimeErrorLog'

describe('runtimeErrorLog', () => {
  beforeEach(() => {
    localStorage.clear()
    __resetRuntimeErrorInstrumentationForTests()
  })

  afterEach(() => {
    __resetRuntimeErrorInstrumentationForTests()
  })

  it('appends, reads, and clears runtime entries', () => {
    appendRuntimeErrorLogEntry({
      kind: 'error',
      message: 'unit test failure',
      source: 'test',
    })

    const log = getRuntimeErrorLog()
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({
      kind: 'error',
      message: 'unit test failure',
      source: 'test',
    })
    expect(typeof log[0].id).toBe('string')
    expect(typeof log[0].timestamp).toBe('number')

    clearRuntimeErrorLog()
    expect(getRuntimeErrorLog()).toEqual([])
  })

  it('captures window error events after instrumentation is installed', () => {
    const cleanup = installRuntimeErrorInstrumentation()

    const event = new ErrorEvent('error', {
      message: 'window boom',
      filename: 'app.ts',
      lineno: 7,
      colno: 3,
      error: new Error('window boom'),
    })
    window.dispatchEvent(event)

    const log = getRuntimeErrorLog()
    expect(
      log.some((entry) => entry.kind === 'error' && entry.message.includes('window boom'))
    ).toBe(true)

    cleanup()
  })

  it('records prior unclean session as session-abort', () => {
    localStorage.setItem(
      'diagram-manager.runtime-session.v1',
      JSON.stringify({
        sessionId: 'old-session',
        startedAt: Date.now() - 1000,
        lastHeartbeat: Date.now() - 1000,
        cleanExit: false,
        trail: [{ event: 'visibility:hidden', at: Date.now() - 1200 }],
      })
    )

    const cleanup = installRuntimeErrorInstrumentation()

    const log = getRuntimeErrorLog()
    const sessionAbort = log.find((entry) => entry.kind === 'session-abort')
    expect(sessionAbort).toBeDefined()
    expect(sessionAbort?.details).toMatchObject({
      previousSessionId: 'old-session',
      likelyCause: 'likely-background-kill-or-crash',
    })

    cleanup()
  })

  it('classifies visible unclean sessions as foreground crash/force-close', () => {
    localStorage.setItem(
      'diagram-manager.runtime-session.v1',
      JSON.stringify({
        sessionId: 'visible-old-session',
        startedAt: Date.now() - 2000,
        lastHeartbeat: Date.now() - 1200,
        cleanExit: false,
        trail: [{ event: 'visibility:visible', at: Date.now() - 1500 }],
      })
    )

    const cleanup = installRuntimeErrorInstrumentation()

    const log = getRuntimeErrorLog()
    const sessionAbort = log.find(
      (entry) =>
        entry.kind === 'session-abort' && entry.details?.previousSessionId === 'visible-old-session'
    )
    expect(sessionAbort).toBeDefined()
    expect(sessionAbort?.details).toMatchObject({
      likelyCause: 'foreground-crash-or-force-close',
    })

    cleanup()
  })

  it('suppresses low-confidence unknown session-abort events with short heartbeat gaps', () => {
    localStorage.setItem(
      'diagram-manager.runtime-session.v1',
      JSON.stringify({
        sessionId: 'unknown-short-gap',
        startedAt: Date.now() - 3000,
        lastHeartbeat: Date.now() - 10_000,
        cleanExit: false,
        trail: [{ event: 'online', at: Date.now() - 11_000 }],
      })
    )

    const cleanup = installRuntimeErrorInstrumentation()

    const log = getRuntimeErrorLog()
    const sessionAbort = log.find(
      (entry) =>
        entry.kind === 'session-abort' && entry.details?.previousSessionId === 'unknown-short-gap'
    )
    expect(sessionAbort).toBeUndefined()

    cleanup()
  })
})
