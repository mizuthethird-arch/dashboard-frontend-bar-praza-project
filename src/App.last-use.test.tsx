// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import App from './App'
import { router, routes } from './app/router'
import { announceAuthEvent, AUTH_EVENTS } from './features/auth/auth-sync'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, MAGIC_LINK_ROUTE } from './features/auth/routes'
import { meBody } from './test/me-body'

const KEY = 'bp-last-use'
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const SESSION = {
  user: { id: 'user-1', email: 'ana@praza.test', displayName: 'Ana Ruiz' },
  staff: { id: 'staff-1', venueId: 'venue-1', role: 'owner' },
}

/** Each case runs on a later day, so nothing a module remembers from the last case reaches it. */
let today = Date.parse('2026-12-26T08:00:00.000Z')
let signedIn = false
/** The connection breaks while a sign-in is on its way, once the API has opened the session or before. */
let lostAnswer: 'after the sign-in' | 'before the sign-in' | undefined
let meRequests = 0
let channels: FakeChannel[] = []

class FakeChannel {
  onmessage: ((event: { data: unknown }) => void) | null = null
  constructor() {
    channels.push(this)
  }
  postMessage() {}
  close() {
    this.onmessage = null
  }
}

class FakeSocket {
  onmessage = null
  onopen = null
  onclose = null
  close() {}
}

const stored = () => localStorage.getItem(KEY)
const lastUsed = (ago: number) => {
  const time = String(Date.now() - ago)
  localStorage.setItem(KEY, time)
  return time
}
const touch = () => fireEvent.pointerDown(document.body)

async function openApp(route: string) {
  render(<App />)
  await act(async () => {
    await router.navigate(route)
  })
  await waitFor(() => expect(router.state.location.pathname).toBe(route))
}

function openMailLink() {
  window.history.replaceState(null, '', `${MAGIC_LINK_ROUTE}#token=example`)
  const link = createMemoryRouter(routes, { initialEntries: [MAGIC_LINK_ROUTE] })
  render(<RouterProvider router={link} />)
  return link
}

beforeEach(() => {
  today += DAY
  lostAnswer = undefined
  signedIn = false
  meRequests = 0
  channels = []
  localStorage.clear()
  vi.useFakeTimers({ now: today, toFake: ['Date'] })
  vi.stubGlobal('BroadcastChannel', FakeChannel)
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/auth/me')) {
        meRequests += 1
        return signedIn ? Response.json(meBody()) : new Response(null, { status: 401 })
      }
      const signsIn = path.endsWith('/auth/login') || path.endsWith('/auth/magic-link/verify')
      if (signsIn && init?.method === 'POST') {
        signedIn = lostAnswer !== 'before the sign-in'
        if (lostAnswer) throw new TypeError('Failed to fetch')
        return Response.json(SESSION)
      }
      return new Response(null, { status: 404 })
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('the time of the last use in the panel', () => {
  it('follows a touch on the sign-in page, but does not start again there after 12 hours', async () => {
    await openApp(LOGIN_ROUTE)
    const old = lastUsed(12 * HOUR)
    touch()
    expect(stored()).toBe(old)

    // Past the 30 seconds in which a second touch need not be written.
    vi.setSystemTime(today + MINUTE)
    lastUsed(HOUR)
    touch()
    expect(stored()).toBe(String(today + MINUTE))
  })

  it('starts again with the password, not with the touches and keys before it', async () => {
    await openApp(LOGIN_ROUTE)
    const old = lastUsed(3 * DAY)
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar con correo' }))
    const email = await screen.findByLabelText('Correo electrónico')
    touch()
    fireEvent.keyDown(email, { key: 'a' })
    fireEvent.change(email, { target: { value: 'ana@praza.test' } })
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'not-a-real-one' } })
    expect(stored()).toBe(old)

    fireEvent.submit((email as HTMLInputElement).form as HTMLFormElement)
    // The sign-in plays its closing motion before it opens the panel.
    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 15_000,
    })
    expect(stored()).toBe(String(today))
  }, 20_000)

  it('starts again with a link from the mail', async () => {
    lastUsed(3 * DAY)
    const link = openMailLink()
    await waitFor(() => expect(link.state.location.pathname).toBe(DASHBOARD_ROUTE))
    expect(stored()).toBe(String(today))
  })

  it('starts again with a mail link in the browser of an iPhone, outside the app', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone) Safari')
    lastUsed(3 * DAY)
    openMailLink()
    await screen.findByText(/Sesión iniciada en el navegador/)
    expect(stored()).toBe(String(today))
  })

  it('starts again when the answer to the link is lost but the visitor is signed in', async () => {
    lostAnswer = 'after the sign-in'
    lastUsed(3 * DAY)
    const link = openMailLink()
    await waitFor(() => expect(link.state.location.pathname).toBe(DASHBOARD_ROUTE))
    expect(stored()).toBe(String(today))
  })

  it('stays old when the answer to the link is lost and nobody is signed in', async () => {
    lostAnswer = 'before the sign-in'
    const old = lastUsed(3 * DAY)
    const link = openMailLink()
    await screen.findByRole('button', { name: 'Volver al inicio de sesión' })
    expect(meRequests).toBeGreaterThan(0)
    expect(link.state.location.pathname).toBe(MAGIC_LINK_ROUTE)
    expect(stored()).toBe(old)
  })

  it('starts with the sign-in of this tab, not with other events or with a message of another tab', async () => {
    await openApp(LOGIN_ROUTE)
    const old = lastUsed(3 * DAY)
    const asked = meRequests
    act(() => channels.forEach((channel) => channel.onmessage?.({ data: { type: 'login' } })))
    await waitFor(() => expect(meRequests).toBeGreaterThan(asked))
    AUTH_EVENTS.filter((type) => type !== 'login').forEach((type) => announceAuthEvent(type))
    expect(stored()).toBe(old)

    announceAuthEvent('login')
    expect(stored()).toBe(String(today))
  })

  it('stays old when a signed-in visitor opens the panel, comes back to it and touches it', async () => {
    signedIn = true
    const old = lastUsed(3 * DAY)
    await openApp(DASHBOARD_ROUTE)
    await screen.findByText('Ana Ruiz')
    expect(stored()).toBe(old)

    const asked = meRequests
    fireEvent.focus(window)
    await waitFor(() => expect(meRequests).toBeGreaterThan(asked))
    // Lets the answer of the session check arrive.
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
    touch()
    expect(stored()).toBe(old)
  })

  it('does not follow the requests a page repeats by itself, only the person', async () => {
    vi.useRealTimers()
    vi.useFakeTimers({ now: today, shouldAdvanceTime: true })
    signedIn = true
    await openApp(DASHBOARD_ROUTE)
    const before = lastUsed(HOUR)
    const asked = meRequests
    // Step by step, so the page draws each answer before it asks again.
    for (let step = 0; step < 40; step += 1) {
      await act(() => vi.advanceTimersByTimeAsync(MINUTE / 4))
    }
    expect(meRequests - asked).toBeGreaterThanOrEqual(30)
    expect(stored()).toBe(before)

    touch()
    expect(Number(stored())).toBeGreaterThanOrEqual(today + 10 * MINUTE)
  })
})
