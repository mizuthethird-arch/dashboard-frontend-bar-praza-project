// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropHeldMove, heldMove, heldNotice, releaseHeld, startAuthSync } from './auth-sync'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'
import { reportSessionExpired, sessionConfirmed } from '../../shared/api/session-expired'

class FakeChannel {
  static sent: unknown[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  postMessage(data: unknown) {
    FakeChannel.sent.push(data)
  }
  close() {}
}

function fakeRouter() {
  return {
    state: { location: { pathname: DASHBOARD_ROUTE } },
    navigate: vi.fn(),
    revalidate: vi.fn(),
  }
}

beforeEach(() => {
  FakeChannel.sent = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
  dropHeldMove()
  sessionConfirmed()
})

describe('a 401 inside the dashboard', () => {
  it('tells the other tabs and goes to the login with replace', () => {
    const router = fakeRouter()
    const stop = startAuthSync(router)
    reportSessionExpired()
    stop()
    expect(FakeChannel.sent).toEqual([{ type: 'session-expired' }])
    expect(router.navigate).toHaveBeenCalledWith(LOGIN_ROUTE, { replace: true })
  })

  it('redirects once for two 401s', () => {
    const router = fakeRouter()
    const stop = startAuthSync(router)
    reportSessionExpired()
    reportSessionExpired()
    stop()
    expect(router.navigate).toHaveBeenCalledOnce()
    expect(FakeChannel.sent).toHaveLength(1)
  })

  it('keeps unsaved input behind the banner until the visitor continues', () => {
    const field = document.createElement('input')
    field.value = 'nota sin guardar'
    document.body.append(field)
    const router = fakeRouter()
    const stop = startAuthSync(router)
    reportSessionExpired()

    expect(router.navigate).not.toHaveBeenCalled()
    expect(heldMove()).not.toBeNull()
    expect(heldNotice()).toBe('La sesión ha caducado.')

    releaseHeld()?.()
    stop()
    expect(router.navigate).toHaveBeenCalledWith(LOGIN_ROUTE, { replace: true })
  })

  it('stops handling 401s once the sync stops', () => {
    const router = fakeRouter()
    startAuthSync(router)()
    reportSessionExpired()
    expect(router.navigate).not.toHaveBeenCalled()
  })
})
