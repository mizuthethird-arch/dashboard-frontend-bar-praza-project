import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, errorForStatus, unauthorizedError } from './errors'
import { onSessionExpired, reportSessionExpired, sessionConfirmed } from './session-expired'

afterEach(() => {
  sessionConfirmed()
})

describe('the session-expired report', () => {
  it('runs the registered handler', () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    reportSessionExpired()
    stop()
    expect(handler).toHaveBeenCalledOnce()
  })

  it('runs the handler once for two 401s in a row', () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    reportSessionExpired()
    reportSessionExpired()
    stop()
    expect(handler).toHaveBeenCalledOnce()
  })

  it('runs again once a session was confirmed after the first 401', () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    reportSessionExpired()
    sessionConfirmed()
    reportSessionExpired()
    stop()
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('does nothing when no handler is registered', () => {
    expect(() => reportSessionExpired()).not.toThrow()
  })

  it('stops calling a handler once it is unregistered', () => {
    const handler = vi.fn()
    onSessionExpired(handler)()
    reportSessionExpired()
    expect(handler).not.toHaveBeenCalled()
  })

  it('keeps a newer handler when an older one unregisters', () => {
    const older = vi.fn()
    const newer = vi.fn()
    const stopOlder = onSessionExpired(older)
    const stopNewer = onSessionExpired(newer)
    stopOlder()
    reportSessionExpired()
    stopNewer()
    expect(newer).toHaveBeenCalledOnce()
    expect(older).not.toHaveBeenCalled()
  })
})

describe('unauthorizedError', () => {
  it('reports the expiry and answers the unauthorized error', () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    const error = unauthorizedError()
    stop()
    expect(error).toBeInstanceOf(ApiError)
    expect(error.kind).toBe('unauthorized')
    expect(handler).toHaveBeenCalledOnce()
  })
})

describe('errorForStatus', () => {
  it('reports a 401 as an expiry', () => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    expect(errorForStatus(401).kind).toBe('unauthorized')
    stop()
    expect(handler).toHaveBeenCalledOnce()
  })

  it.each([403, 429, 500])('never reports a %i as an expiry', (status) => {
    const handler = vi.fn()
    const stop = onSessionExpired(handler)
    errorForStatus(status)
    stop()
    expect(handler).not.toHaveBeenCalled()
  })
})
