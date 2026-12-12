// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  announceAuthEvent,
  AUTH_PING_KEY,
  dropHeldMove,
  heldMove,
  startAuthSync,
} from './auth-sync'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'

class FakeChannel {
  static open: FakeChannel[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  readonly name: string
  constructor(name: string) {
    this.name = name
    FakeChannel.open.push(this)
  }
  postMessage(data: unknown) {
    for (const channel of FakeChannel.open) {
      if (channel !== this && channel.name === this.name) channel.onmessage?.({ data })
    }
  }
  close() {
    FakeChannel.open = FakeChannel.open.filter((channel) => channel !== this)
  }
}

const SESSION_BODY = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
  staff_id: 's-1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Encargado Test',
  role: 'encargado',
}

function fakeRouter(pathname = LOGIN_ROUTE) {
  const router = {
    state: { location: { pathname } },
    navigate: vi.fn((to: string) => {
      router.state.location.pathname = to
    }),
    revalidate: vi.fn(),
  }
  return router
}

function answerMe(status: number) {
  const fetchMock = vi.fn(async () =>
    status === 200
      ? new Response(JSON.stringify(SESSION_BODY), { status })
      : new Response(null, { status }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  FakeChannel.open = []
  vi.stubGlobal('BroadcastChannel', FakeChannel)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  document.body.replaceChildren()
  dropHeldMove()
})

describe('a tab that hears another tab', () => {
  it('moves a waiting login tab to its home on a login from another tab, with no reload', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)

    new FakeChannel('bp-auth').postMessage({ type: 'login' })
    await vi.waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true }),
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    stop()
  })

  it('does not react to the events its own tab announces', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)
    const field = document.body.appendChild(document.createElement('input'))
    field.value = 'typed here'

    announceAuthEvent('login')
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(router.navigate).not.toHaveBeenCalled()
    expect(heldMove()).toBeNull()
    stop()
  })

  it('announces to the other tabs from a tab that is listening', () => {
    const heard = vi.fn()
    const other = new FakeChannel('bp-auth')
    other.onmessage = (event) => heard(event.data)
    const stop = startAuthSync(fakeRouter())

    announceAuthEvent('logout')

    expect(heard).toHaveBeenCalledWith({ type: 'logout' })
    stop()
  })

  it('announces again after its own listening stopped', () => {
    const heard = vi.fn()
    const other = new FakeChannel('bp-auth')
    other.onmessage = (event) => heard(event.data)
    startAuthSync(fakeRouter())()

    announceAuthEvent('logout')

    expect(heard).toHaveBeenCalledWith({ type: 'logout' })
  })

  it('ignores the names it does not know, including the magic-link handshake', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)
    const sender = new FakeChannel('bp-auth')

    sender.postMessage({ type: 'logged-in' })
    sender.postMessage({ type: 'ack' })
    sender.postMessage(undefined)
    sender.postMessage('login')
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(router.navigate).not.toHaveBeenCalled()
    stop()
  })

  it('never trusts the payload: extra fields and hostile values change nothing', async () => {
    const router = fakeRouter(DASHBOARD_ROUTE)
    answerMe(401)
    const stop = startAuthSync(router)
    const sender = new FakeChannel('bp-auth')

    sender.postMessage({
      type: 'logout',
      token: 'abc',
      profile: { role: 'floor' },
      to: 'https://example.com',
    })
    await vi.waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith(LOGIN_ROUTE, { replace: true }),
    )

    expect(router.navigate).not.toHaveBeenCalledWith('https://example.com', expect.anything())
    stop()
  })

  it('stops listening once stopped', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)

    stop()
    announceAuthEvent('login')
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('a tab without BroadcastChannel', () => {
  beforeEach(() => {
    vi.stubGlobal('BroadcastChannel', undefined)
  })

  it('hears a sign-in through the storage event', async () => {
    const router = fakeRouter()
    answerMe(200)
    const stop = startAuthSync(router)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: AUTH_PING_KEY,
        newValue: JSON.stringify({ type: 'login', at: 1 }),
      }),
    )
    await vi.waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true }),
    )
    stop()
  })

  it('ignores storage events for other keys and for unknown or malformed pings', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)

    window.dispatchEvent(
      new StorageEvent('storage', { key: 'other', newValue: '{"type":"login"}' }),
    )
    window.dispatchEvent(
      new StorageEvent('storage', { key: AUTH_PING_KEY, newValue: '{"type":"nope"}' }),
    )
    window.dispatchEvent(new StorageEvent('storage', { key: AUTH_PING_KEY, newValue: '{not json' }))
    window.dispatchEvent(new StorageEvent('storage', { key: AUTH_PING_KEY, newValue: null }))
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    stop()
  })

  it('asks the login page to load again when a signed-out visitor regains focus there', async () => {
    const router = fakeRouter(LOGIN_ROUTE)
    answerMe(401)
    const stop = startAuthSync(router)

    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(router.revalidate).toHaveBeenCalledTimes(1))

    expect(router.navigate).not.toHaveBeenCalled()
    stop()
  })

  it('catches up when the tab regains focus', async () => {
    const router = fakeRouter()
    answerMe(200)
    const stop = startAuthSync(router)

    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true }),
    )
    stop()
  })

  it('catches up when the tab becomes visible', async () => {
    const router = fakeRouter()
    answerMe(200)
    const stop = startAuthSync(router)
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')

    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true }),
    )
    visible.mockRestore()
    stop()
  })

  it('does not check on a visibility change to hidden', async () => {
    const router = fakeRouter()
    const fetchMock = answerMe(200)
    const stop = startAuthSync(router)
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    document.dispatchEvent(new Event('visibilitychange'))
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    hidden.mockRestore()
    stop()
  })
})
