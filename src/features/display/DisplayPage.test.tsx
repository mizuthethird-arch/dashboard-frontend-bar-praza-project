// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DISPLAY_ROUTE, PAIR_ROUTE } from '../auth/routes'
import type { StreamEvent } from '../dashboard/console-stream'
import { DisplayPage } from './DisplayPage'

type Handlers = {
  onEvent: (event: StreamEvent) => void
  onStatus?: (online: boolean) => void
}
type Answer = () => Response | Promise<Response>

const PREPARING = 'En preparación'
const READY = 'Listo · pasa a por él'
const OFFLINE = 'Sin conexión. Reconectando…'
const UNPAIRED = 'Esta pantalla no está vinculada.'
const POLL_MS = 30_000

const json =
  (status: number, body: unknown = {}): Answer =>
  () =>
    new Response(JSON.stringify(body), { status })
const board = (preparing: string[], ready: string[]) => json(200, { preparing, ready })
const lostConnection: Answer = () => {
  throw new TypeError('Failed to fetch')
}

let heartbeat: Answer
let numbers: Answer
let calls: string[]
let stream: Handlers
const stop = vi.fn()
const connect = vi.fn((handlers: Handlers) => {
  stream = handlers
  return stop
})

// Lets the pending requests finish; the timers that are faked do not run here.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
  })
}

async function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
  await settle()
}

async function send(type: StreamEvent['type']) {
  act(() => stream.onEvent({ type, data: {} }))
  await settle()
}

async function status(online: boolean) {
  act(() => stream.onStatus?.(online))
  await settle()
}

function renderPage(page = <DisplayPage connect={connect} />) {
  const router = createMemoryRouter(
    [
      { path: DISPLAY_ROUTE, element: page },
      { path: PAIR_ROUTE, element: <p>Vincular</p> },
    ],
    { initialEntries: [DISPLAY_ROUTE] },
  )
  return render(<RouterProvider router={router} />)
}

async function openPage() {
  const view = renderPage()
  await settle()
  return view
}

/** An answer the test gives later. */
function later() {
  let resolve: (response: Response) => void = () => {}
  const promise = new Promise<Response>((done) => (resolve = done))
  return { answer: () => promise, resolve: (response: Response) => resolve(response) }
}

const listed = (region: string) =>
  within(screen.getByRole('region', { name: region }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-22T19:05:00.000Z'))
  heartbeat = json(200)
  numbers = board(['42', '43'], ['41'])
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      calls.push(path)
      return path === '/api/v1/devices/heartbeat' ? heartbeat() : numbers()
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the board', () => {
  it('shows the numbers in their region, in the order they came', async () => {
    await openPage()

    expect(screen.getByRole('heading', { level: 1, name: 'Recogida' })).toBeTruthy()
    expect(listed(PREPARING)).toEqual(['#42', '#43'])
    expect(listed(READY)).toEqual(['#41'])
  })

  it('leaves a ticket code as it is', async () => {
    numbers = board([], ['B-12'])
    await openPage()

    expect(listed(READY)).toEqual(['B-12'])
  })

  it('shows no items when nothing is on the board', async () => {
    numbers = board([], [])
    await openPage()

    expect(listed(PREPARING)).toEqual([])
    expect(listed(READY)).toEqual([])
  })

  it.each([
    [3, '--text-tv-number-ready'],
    [4, '--text-tv-number)'],
  ])('draws %i ready numbers in a size that fits', async (count, font) => {
    numbers = board([], ['41', '42', '43', '44'].slice(0, count))
    await openPage()

    const list = within(screen.getByRole('region', { name: READY })).getByRole('list')
    expect(list.className).toContain(font)
  })

  it('announces the ready numbers politely', async () => {
    await openPage()

    expect(screen.getByRole('region', { name: READY }).getAttribute('aria-live')).toBe('polite')
  })

  it('tells how to order and that names are never shown', async () => {
    await openPage()

    expect(
      screen.getByText(
        'Pide en la app o escaneando el QR de tu mesa · solo se muestra el número, nunca el nombre',
      ),
    ).toBeTruthy()
  })

  it('never shows a name, even if the answer carried one', async () => {
    numbers = json(200, { preparing: [], ready: ['41'], customer_name: 'Pablo' })
    await openPage()

    expect(listed(READY)).toEqual(['#41'])
    expect(document.body.textContent).not.toContain('Pablo')
  })

  it('has a clock in Madrid time that moves on', async () => {
    await openPage()
    const clock = () => document.querySelector('time')?.textContent

    expect(clock()).toContain('20:05')
    await wait(60_000)
    expect(clock()).toContain('20:06')
  })
})

describe('keeping up to date', () => {
  it('wakes the display before it asks for the numbers', async () => {
    await openPage()

    expect(calls).toEqual(['/api/v1/devices/heartbeat', '/api/v1/display/ready'])
  })

  it('does it again every 30 seconds', async () => {
    await openPage()
    calls = []

    await wait(POLL_MS - 1)
    expect(calls).toEqual([])
    await wait(1)
    expect(calls).toEqual(['/api/v1/devices/heartbeat', '/api/v1/display/ready'])
  })

  it.each(['order.status_changed', 'resync'] as const)(
    'only reads the numbers on %s',
    async (type) => {
      await openPage()
      calls = []
      numbers = board([], ['42'])

      await send(type)

      expect(calls).toEqual(['/api/v1/display/ready'])
      expect(listed(READY)).toEqual(['#42'])
    },
  )

  it.each(['order.created', 'alert.raised', 'venue.status'] as const)(
    'does nothing on %s',
    async (type) => {
      await openPage()
      calls = []

      await send(type)

      expect(calls).toEqual([])
    },
  )

  it.each([true, false])('wakes the display when the stream says online is %s', async (online) => {
    await openPage()
    calls = []

    await status(online)

    expect(calls).toEqual(['/api/v1/devices/heartbeat', '/api/v1/display/ready'])
  })

  it('ignores numbers older than the newest ones', async () => {
    await openPage()
    const old = later()
    numbers = old.answer
    await send('order.status_changed')
    numbers = board([], ['43'])
    await send('order.status_changed')

    old.resolve(Response.json({ preparing: ['43'], ready: [] }))
    await settle()

    expect(listed(PREPARING)).toEqual([])
    expect(listed(READY)).toEqual(['#43'])
  })

  it('ignores a heartbeat answer older than the newest one', async () => {
    const old = later()
    heartbeat = old.answer
    await openPage()
    heartbeat = json(200)
    await wait(POLL_MS)

    old.resolve(new Response(null, { status: 401 }))
    await settle()

    expect(screen.queryByText(UNPAIRED)).toBeNull()
    expect(listed(READY)).toEqual(['#41'])
  })
})

describe('the live stream', () => {
  it('opens once, however many times the display wakes', async () => {
    await openPage()
    await wait(POLL_MS)
    await status(true)

    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('does not open before the display is paired', async () => {
    const pending = later()
    heartbeat = pending.answer
    await openPage()
    expect(connect).not.toHaveBeenCalled()

    pending.resolve(Response.json({}))
    await settle()
    expect(connect).toHaveBeenCalledTimes(1)
  })

  it('stops with the page, and so does the polling', async () => {
    const view = await openPage()
    calls = []

    view.unmount()
    await wait(POLL_MS)

    expect(stop).toHaveBeenCalledTimes(1)
    expect(calls).toEqual([])
  })

  it('is the console stream by default', async () => {
    const opened: string[] = []
    vi.stubGlobal(
      'WebSocket',
      class {
        constructor(url: string) {
          opened.push(url)
        }
        close() {}
      },
    )
    renderPage(<DisplayPage />)
    await settle()

    expect(opened).toHaveLength(1)
    expect(new URL(opened[0]).pathname).toBe('/api/v1/console/stream')
  })
})

describe('without connection', () => {
  it('says so as soon as the stream drops, and keeps the numbers', async () => {
    await openPage()
    heartbeat = later().answer

    await status(false)

    expect(screen.getByRole('alert').textContent).toBe(OFFLINE)
    expect(listed(READY)).toEqual(['#41'])
  })

  it.each([
    ['the connection is lost', lostConnection],
    ['the server fails', json(500)],
  ])('says so when %s, and keeps the numbers', async (_case, answer) => {
    await openPage()
    heartbeat = answer

    await wait(POLL_MS)

    expect(screen.getByRole('alert').textContent).toBe(OFFLINE)
    expect(listed(PREPARING)).toEqual(['#42', '#43'])
    expect(listed(READY)).toEqual(['#41'])
  })

  it('takes the message away on the next success', async () => {
    heartbeat = lostConnection
    await openPage()
    expect(screen.getByRole('alert')).toBeTruthy()

    heartbeat = json(200)
    await wait(POLL_MS)

    expect(screen.queryByRole('alert')).toBeNull()
    expect(listed(READY)).toEqual(['#41'])
  })

  it('keeps the numbers when only their request fails', async () => {
    await openPage()
    numbers = json(500)

    await send('order.status_changed')

    expect(listed(READY)).toEqual(['#41'])
  })
})

describe('a screen that is not paired', () => {
  it('says so, links to the pairing screen and asks for no numbers', async () => {
    heartbeat = json(401)
    await openPage()

    expect(screen.getByText(UNPAIRED)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Vincular pantalla' }).getAttribute('href')).toBe(
      PAIR_ROUTE,
    )
    expect(calls).toEqual(['/api/v1/devices/heartbeat'])
    expect(connect).not.toHaveBeenCalled()
  })

  it('drops the numbers and the stream when the owner disconnects it', async () => {
    await openPage()
    heartbeat = json(401)

    await status(false)

    expect(screen.getByText(UNPAIRED)).toBeTruthy()
    expect(screen.queryAllByRole('listitem')).toEqual([])
    expect(document.body.textContent).not.toContain('#41')
    expect(stop).toHaveBeenCalledTimes(1)
  })
})
