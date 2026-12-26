// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { DASHBOARD_ROUTE, HOURS_ROUTE } from '../features/auth/routes'
import { DESKTOP_QUERY } from '../features/dashboard/use-compact'
import { meBody } from '../test/me-body'

const MINUTE = 60_000
/** The status is asked again every 15 seconds; the rest is room for the answer. */
const GRACE = 20_000

const VISITOR = meBody({ permissions: ['orders.view', 'orders.pause', 'hours.manage'] })

let venue: ReturnType<typeof stubVenue>
let sockets: FakeSocket[]

class FakeSocket {
  onmessage: ((event: MessageEvent) => void) | null = null
  onopen: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null
  constructor() {
    sockets.push(this)
  }
  close() {}
}

/**
 * The venue as its service answers: a pause leaves `accepting_orders` as it is, because that is a
 * setting of its own, and a pause whose end has passed is gone at the next read, with no event.
 */
function stubVenue() {
  const state = { accepting: true, openNow: true, fails: false, down: false, failedReads: 0 }
  let pausedUntil: number | undefined
  let holding = false
  let held: (() => void)[] = []

  const status = () => {
    const paused = pausedUntil !== undefined && Date.now() < pausedUntil
    return {
      accepting_orders: state.accepting,
      paused,
      pause: paused
        ? { until: new Date(pausedUntil ?? 0).toISOString(), reason: null, by: 'Ana Ruiz' }
        : null,
      open_now: state.openNow,
      closes_at: null,
      demo_mode: false,
      closed_reason: null,
    }
  }
  const pauseFor = (minutes: number) => {
    pausedUntil = Date.now() + minutes * MINUTE
  }

  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/auth/me')) return Response.json(VISITOR)
      if (path === '/api/v1/venue/status') {
        // A held answer says what was true when it was asked for.
        const answer = Response.json(status())
        if (holding) await new Promise<void>((resolve) => held.push(resolve))
        if (!state.down) return answer
        state.failedReads += 1
        return new Response(null, { status: 500 })
      }
      if (path === '/api/v1/venue/pause') {
        if (state.fails) return new Response(null, { status: 500 })
        if (init?.method === 'DELETE') pausedUntil = undefined
        else pauseFor(15)
        return Response.json(status())
      }
      return new Response(null, { status: 404 })
    }),
  )
  return {
    state,
    pauseFor,
    holdStatus() {
      holding = true
    },
    heldAnswers: () => held.length,
    releaseStatus() {
      holding = false
      held.forEach((resolve) => resolve())
      held = []
    },
  }
}

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const stateIn = (element: Element | null | undefined) =>
  /pedidos (abiertos|pausados)/i.exec(element?.textContent ?? '')?.[1].toLowerCase()
const menu = () => stateIn(document.querySelector('aside'))
const shown = () => ({ menu: menu(), page: stateIn(document.querySelector('main')) })

const OPEN = { menu: 'abiertos', page: 'abiertos' }
const PAUSED = { menu: 'pausados', page: 'pausados' }

const bothShow = (expected: typeof OPEN) =>
  waitFor(() => expect(shown()).toEqual(expected), { timeout: 1500 })
/** Lets every answer that is on its way arrive and be drawn. */
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** The stream says that the status changed somewhere. */
function announce() {
  const message = { type: 'venue.status', at: new Date().toISOString() }
  act(() => {
    const event = new MessageEvent('message', { data: JSON.stringify(message) })
    sockets.forEach((socket) => socket.onmessage?.(event))
  })
}

async function choosePause() {
  press('Pausar pedidos')
  const dialog = await screen.findByRole('dialog', { name: 'Pausar pedidos' })
  fireEvent.click(within(dialog).getByRole('button', { name: '15 min' }))
}

beforeEach(() => {
  document.cookie = 'bp_csrf=test'
  sockets = []
  venue = stubVenue()
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === DESKTOP_QUERY || query.includes('reduced-motion'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the order status in the menu and on Resumen', () => {
  it('changes in both after pausing and after resuming, with no page change', async () => {
    const router = open(DASHBOARD_ROUTE)
    await bothShow(OPEN)
    const address = router.state.location.key

    await choosePause()
    await bothShow(PAUSED)

    press('Reanudar pedidos')
    await bothShow(OPEN)
    expect(router.state.location.key).toBe(address)
  })

  it('says paused in both on arrival during a pause, and open in both after resuming', async () => {
    venue.pauseFor(15)
    open(DASHBOARD_ROUTE)
    await bothShow(PAUSED)

    press('Reanudar pedidos')
    await bothShow(OPEN)
  })

  it('opens again in both when the pause runs out', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    venue.pauseFor(15)
    open(DASHBOARD_ROUTE)
    await waitFor(() => expect(shown().page).toBe('pausados'))

    await act(() => vi.advanceTimersByTimeAsync(15 * MINUTE + GRACE))
    await bothShow(OPEN)
  })

  it('changes in both when the pause comes from another device', async () => {
    open(DASHBOARD_ROUTE)
    await bothShow(OPEN)

    venue.pauseFor(15)
    announce()
    await bothShow(PAUSED)
  })

  it('stays paused in both when an answer from before the pause arrives after it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    open(DASHBOARD_ROUTE)
    await bothShow(OPEN)

    venue.holdStatus()
    announce()
    await act(() => vi.advanceTimersByTimeAsync(GRACE))
    expect(venue.heldAnswers()).toBeGreaterThan(0)
    await choosePause()
    await waitFor(() => expect(shown().page).toBe('pausados'))

    await act(async () => venue.releaseStatus())
    await settle()
    expect(shown()).toEqual(PAUSED)
  })

  it('changes in neither when the pause fails', async () => {
    open(DASHBOARD_ROUTE)
    await bothShow(OPEN)
    venue.state.fails = true
    await choosePause()
    expect((await screen.findByRole('alert')).textContent).toContain('No se pudo pausar')
    await settle()
    expect(shown()).toEqual(OPEN)
  })

  it('changes in neither when resuming fails', async () => {
    venue.pauseFor(15)
    open(DASHBOARD_ROUTE)
    await waitFor(() => expect(shown().page).toBe('pausados'))
    venue.state.fails = true
    press('Reanudar pedidos')
    await screen.findByText(/No se pudo reanudar/)
    await settle()
    expect(shown()).toEqual(PAUSED)
  })

  it('keeps the last known status in both when asking again fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    venue.pauseFor(15)
    open(DASHBOARD_ROUTE)
    await bothShow(PAUSED)

    venue.state.down = true
    await act(() => vi.advanceTimersByTimeAsync(GRACE))
    expect(venue.state.failedReads).toBeGreaterThan(0)
    expect(shown()).toEqual(PAUSED)
  })

  it.each([
    ['the bar is closed', { openNow: false }],
    ['orders are switched off in the settings', { accepting: false }],
  ])('is open in both without a pause, also when %s', async (_, state) => {
    Object.assign(venue.state, state)
    open(DASHBOARD_ROUTE)
    await bothShow(OPEN)
    await settle()
    expect(shown()).toEqual(OPEN)
  })
})

describe('the order status in the menu on "Horario y pedidos"', () => {
  const heading = () => screen.findByRole('heading', { level: 1, name: 'Horario y pedidos' })
  const menuShows = (expected: string) =>
    waitFor(() => expect(menu()).toBe(expected), { timeout: 1500 })

  it('is still right after pausing on Resumen and going there', async () => {
    open(DASHBOARD_ROUTE)
    await bothShow(OPEN)
    await choosePause()
    await waitFor(() => expect(shown().page).toBe('pausados'))

    fireEvent.click(screen.getByRole('link', { name: 'Horario y pedidos' }))
    await heading()
    await settle()
    await menuShows('pausados')
  })

  it('shows a pause from another device within 20 seconds, with no event', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    open(HOURS_ROUTE)
    await heading()
    await menuShows('abiertos')

    venue.pauseFor(15)
    await act(() => vi.advanceTimersByTimeAsync(GRACE))
    await menuShows('pausados')
  })

  it('opens again when the pause runs out there', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    venue.pauseFor(15)
    open(HOURS_ROUTE)
    await heading()
    await menuShows('pausados')

    await act(() => vi.advanceTimersByTimeAsync(15 * MINUTE + GRACE))
    await menuShows('abiertos')
  })
})
