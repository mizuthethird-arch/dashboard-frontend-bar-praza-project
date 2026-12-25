// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, RouterProvider } from 'react-router'
import type { ConsoleCard } from '../../../shared/api/console'
import { CONSOLE_ROUTE, LOGIN_ROUTE, SWITCH_ROUTE } from '../../auth/routes'
import { createDashboardApi, type DashboardApi } from '../api/client'
import { ALL_PERMISSIONS } from '../api/permissions'
import { DashboardServices, type StreamConnect } from '../api/services'
import type { StreamEvent } from '../console-stream'
import { ConsolePage } from './ConsolePage'

const card = (overrides: Partial<ConsoleCard> = {}): ConsoleCard => ({
  id: 'o44',
  number: '44',
  channel: 'app',
  status: 'new',
  customer_name: 'Pablo',
  is_asap: false,
  pickup_at: '2026-12-11T20:35:00.000Z',
  placed_at: '2026-12-11T20:30:00.000Z',
  total_cents: 1600,
  minutes_waiting: 2,
  late: false,
  table_label: null,
  lines: [
    { name: 'Pimientos de Padrón', qty: 2, note: null },
    { name: 'Pulpo á feira', qty: 1, note: 'Sin pimentón' },
  ],
  ...overrides,
})

const BOARD = {
  business_date: '2026-12-11',
  new: [card()],
  preparing: [
    card({
      id: 'o42',
      number: '42',
      status: 'preparing',
      customer_name: 'Marcos',
      late: true,
      minutes_waiting: 22,
    }),
  ],
  ready: [
    card({
      id: 'o41',
      number: '41',
      status: 'ready',
      channel: 'phone',
      customer_name: null,
      is_asap: true,
      lines: [],
    }),
  ],
}

const EMPTY = { business_date: '2026-12-11', new: [], preparing: [], ready: [] }

type Answer = () => Response | Promise<Response>
const json =
  (body: unknown, status = 200): Answer =>
  () =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

let answers: Record<string, Answer[]>
let fetcher: ReturnType<typeof vi.fn>

function stubApi(routes: Record<string, Answer | Answer[]>) {
  answers = { 'GET /api/v1/shifts/current': [json({ shift: null })] }
  for (const [key, value] of Object.entries(routes))
    answers[key] = Array.isArray(value) ? value : [value]
  fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${(init?.method ?? 'GET').toUpperCase()} ${url}`
    const queue = answers[key]
    if (!queue) return new Response(null, { status: 404 })
    const next = queue.length > 1 ? queue.shift()! : queue[0]
    return next()
  })
  vi.stubGlobal('fetch', fetcher)
}

const boardCalls = () =>
  fetcher.mock.calls.filter(([url]) => url === '/api/v1/console/orders').length

const movesOf = (id: string) =>
  fetcher.mock.calls
    .filter(([url]) => url === `/api/v1/orders/${id}/status`)
    .map(([, init]) => JSON.parse((init as RequestInit).body as string))

/** Lets every answer that has already arrived reach the screen. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

/** An answer that waits until it is released. */
function heldAnswer() {
  let release: (response: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => (release = resolve))
  return { answer: () => pending, release: () => release(new Response('{}', { status: 200 })) }
}

let stream: { onEvent: (event: StreamEvent) => void; onStatus?: (online: boolean) => void }

function openConsole(options: { permissions?: string[]; api?: Partial<DashboardApi> } = {}) {
  const base = createDashboardApi('mock')
  const permissions = options.permissions ?? [...ALL_PERMISSIONS]
  const api: DashboardApi = {
    ...base,
    me: async () => ({ ...(await base.me()), permissions }),
    ...options.api,
  }
  const connect: StreamConnect = (handlers) => {
    stream = handlers
    return () => {}
  }
  const router = createMemoryRouter(
    [
      {
        path: CONSOLE_ROUTE,
        element: (
          <DashboardServices.Provider value={{ api, connect }}>
            <ConsolePage />
          </DashboardServices.Provider>
        ),
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
      { path: SWITCH_ROUTE, element: <p>Switch page</p> },
    ],
    { initialEntries: [CONSOLE_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return { user: userEvent.setup(), router }
}

const column = (name: string) => screen.getByRole('region', { name })

class FakeAudio {
  static plays = 0
  state = 'running'
  currentTime = 0
  destination = {}
  resume() {
    return Promise.resolve()
  }
  createOscillator() {
    return {
      frequency: { value: 0 },
      connect: () => {},
      start: () => {
        FakeAudio.plays += 1
      },
      stop: () => {},
    }
  }
  createGain() {
    return {
      gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: () => {},
    }
  }
}

beforeEach(() => {
  document.cookie = 'bp_csrf=token-1'
  localStorage.clear()
  FakeAudio.plays = 0
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('AudioContext', FakeAudio)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('ConsolePage', () => {
  it('has one theme button in the page header', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByRole('region', { name: 'Nuevos' })
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!
    expect(within(header).getAllByRole('button', { name: /Activar modo/ })).toHaveLength(1)
  })

  it('shows the three columns with their counts and cards', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()

    const nuevos = await screen.findByRole('region', { name: 'Nuevos' })
    expect(within(nuevos).getByText('1')).toBeTruthy()
    expect(within(nuevos).getByText('#44')).toBeTruthy()
    expect(within(nuevos).getByText('Pablo')).toBeTruthy()
    expect(within(nuevos).getByText('Recoger 21:35')).toBeTruthy()
    expect(within(nuevos).getByText('2 min')).toBeTruthy()
    expect(within(nuevos).getByText('Pimientos de Padrón')).toBeTruthy()
    expect(within(nuevos).getByText('Sin pimentón')).toBeTruthy()
    expect(within(nuevos).getByText('App')).toBeTruthy()
    expect(within(column('Preparando')).getByText('#42')).toBeTruthy()
    expect(within(column('Listos')).getByText('Sin nombre')).toBeTruthy()
    expect(within(column('Listos')).getByText('Lo antes posible')).toBeTruthy()
    expect(within(column('Listos')).getByText('Teléfono')).toBeTruthy()
  })

  it.each([
    ['table', '4', 'Mesa 4'],
    ['table', null, 'Mesa'],
    ['app', null, 'App'],
  ])('labels an order of channel %s and table %s as "%s"', async (channel, table_label, chip) => {
    const order = card({ channel, table_label })
    stubApi({ 'GET /api/v1/console/orders': json({ ...EMPTY, new: [order] }) })
    openConsole()

    const article = await screen.findByRole('article', { name: 'Pedido #44' })
    expect(within(article).getByText(chip)).toBeDefined()
  })

  it('flags a late order with words, not only color', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()

    const preparando = await screen.findByRole('region', { name: 'Preparando' })
    expect(within(preparando).getByText('Retrasado')).toBeTruthy()
    expect(within(column('Nuevos')).queryByText('Retrasado')).toBeNull()
  })

  it('shows the empty state when there are no orders', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()

    expect(await screen.findByText('No hay pedidos ahora mismo.')).toBeTruthy()
  })

  it('shows no access and loads no orders without orders.view', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole({ permissions: ['reports.view'] })

    expect(await screen.findByText('No tienes permiso para ver los pedidos.')).toBeTruthy()
    expect(boardCalls()).toBe(0)
    expect(screen.getByRole('link', { name: 'Cambiar de persona' })).toBeTruthy()
  })

  it('opens the switch of person', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user, router } = openConsole()

    await user.click(await screen.findByRole('link', { name: 'Cambiar de persona' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(SWITCH_ROUTE))
  })

  it('moves an order with one tap and an idempotency key', async () => {
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o44/status': json({}),
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: 'Empezar a preparar #44' }))

    await waitFor(() => expect(within(column('Preparando')).getByText('#44')).toBeTruthy())
    expect(within(column('Nuevos')).queryByText('#44')).toBeNull()
    const post = fetcher.mock.calls.find(([url]) => url === '/api/v1/orders/o44/status')!
    const init = post[1] as RequestInit
    expect(init.body).toBe(JSON.stringify({ to: 'preparing' }))
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toMatch(/.{8,}/)
  })

  it('marks ready and hands over from the other columns', async () => {
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o42/status': json({}),
      'POST /api/v1/orders/o41/status': json({}),
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: 'Marcar listo #42' }))
    await user.click(screen.getByRole('button', { name: 'Entregado #41' }))

    await waitFor(() => expect(within(column('Listos')).queryByText('#41')).toBeNull())
    expect(within(column('Listos')).getByText('#42')).toBeTruthy()
  })

  it('rolls back on 409 and reloads the board', async () => {
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o44/status': json({ error: { code: 'invalid_transition' } }, 409),
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: 'Empezar a preparar #44' }))

    expect(await screen.findByText('Otro dispositivo ya ha movido el pedido #44.')).toBeTruthy()
    expect(within(column('Nuevos')).getByText('#44')).toBeTruthy()
    await waitFor(() => expect(boardCalls()).toBe(2))
  })

  it('rolls back when the move fails', async () => {
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o44/status': json({}, 500),
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: 'Empezar a preparar #44' }))

    expect(
      await screen.findByText('No se pudo mover el pedido #44. Inténtalo de nuevo.'),
    ).toBeTruthy()
    expect(within(column('Nuevos')).getByText('#44')).toBeTruthy()
  })

  it('opens the bill of an order with Cobrar and reloads the board after a change', async () => {
    const bill = {
      order_id: 'o44',
      total_cents: 1600,
      paid_cents: 0,
      comped_cents: 0,
      due_cents: 1600,
      items: [],
      comps: [],
      split: null,
    }
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'GET /api/v1/orders/o44/bill': json(bill),
      'POST /api/v1/orders/o44/payments': json(
        {
          id: 'p1',
          method: 'card_terminal',
          amount_cents: 1600,
          change_cents: 0,
          refunded_cents: 0,
          split_part_id: null,
        },
        201,
      ),
    })
    const { user } = openConsole()
    await screen.findByText('#44')
    await user.click(screen.getByRole('button', { name: 'Cobrar #44' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cobrar #44' })
    const before = boardCalls()
    await user.click(await within(dialog).findByRole('button', { name: 'Cobrar 16,00 €' }))
    await user.click(within(dialog).getByRole('tab', { name: 'Tarjeta' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cobrar 16,00 €' }))
    await waitFor(() => expect(boardCalls()).toBeGreaterThan(before))
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows the payments of an order to refund only with payments.refund', async () => {
    const payments = {
      order_id: 'o44',
      paid_cents: 1600,
      refunded_cents: 0,
      items: [
        {
          id: 'p1',
          method: 'cash',
          amount_cents: 1600,
          change_cents: 0,
          refunded_cents: 0,
          split_part_id: null,
        },
      ],
    }
    const bill = {
      order_id: 'o44',
      total_cents: 1600,
      paid_cents: 1600,
      comped_cents: 0,
      due_cents: 0,
      items: [],
      comps: [],
      split: null,
    }
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'GET /api/v1/orders/o44/bill': json(bill),
      'GET /api/v1/orders/o44/payments': json(payments),
    })
    const owner = openConsole()
    await screen.findByText('#44')
    await owner.user.click(screen.getByRole('button', { name: 'Cobrar #44' }))
    expect(await screen.findByRole('button', { name: 'Reembolsar efectivo 16,00 €' })).toBeTruthy()
    cleanup()
    const floor = openConsole({
      permissions: ['orders.view', 'console.status', 'payments.collect'],
    })
    await screen.findByText('#44')
    await floor.user.click(screen.getByRole('button', { name: 'Cobrar #44' }))
    await screen.findByText('Cuenta cobrada.')
    expect(screen.queryByRole('button', { name: /^Reembolsar/ })).toBeNull()
  })

  it('hides Cobrar without payments.collect', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole({ permissions: ['orders.view', 'console.status'] })
    await screen.findByText('#44')
    expect(screen.queryByRole('button', { name: 'Cobrar #44' })).toBeNull()
  })

  it('keeps Cobrar working while the live stream is offline', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')
    act(() => stream.onStatus?.(false))
    expect((screen.getByRole('button', { name: 'Cobrar #44' }) as HTMLButtonElement).disabled).toBe(
      false,
    )
  })

  it('hides the moves without console.status', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole({ permissions: ['orders.view'] })

    await screen.findByRole('region', { name: 'Nuevos' })
    expect(screen.queryByRole('button', { name: /Empezar a preparar/ })).toBeNull()
  })

  it('reloads the board on order events from the stream', async () => {
    stubApi({ 'GET /api/v1/console/orders': [json(EMPTY), json(BOARD)] })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: false } }))

    expect(await screen.findByText('#44')).toBeTruthy()
    act(() => stream.onEvent({ type: 'order.status_changed' }))
    act(() => stream.onEvent({ type: 'order.items_sent' }))
    act(() => stream.onEvent({ type: 'resync' }))
    await waitFor(() => expect(boardCalls()).toBe(5))
  })

  it('plays the sound for a new app order once sound is on', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user } = openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: true } }))
    expect(FakeAudio.plays).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))
    expect(screen.getByRole('button', { name: 'Sonido activo' })).toBeTruthy()

    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: true } }))
    expect(FakeAudio.plays).toBe(2)

    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: false } }))
    act(() => stream.onEvent({ type: 'order.created' }))
    expect(FakeAudio.plays).toBe(2)
  })

  it('keeps the sound on after a reload and unlocks the audio on the first tap', async () => {
    localStorage.setItem('bp_console_sound', 'on')
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user } = openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')
    expect(screen.getByRole('button', { name: 'Sonido activo' })).toBeTruthy()

    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: true } }))
    expect(FakeAudio.plays).toBe(0)

    await user.click(screen.getByText('Consola'))
    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: true } }))
    expect(FakeAudio.plays).toBe(2)
  })

  it('mutes the console with the toggle and remembers it', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user } = openConsole()
    await user.click(await screen.findByRole('button', { name: 'Activar sonido' }))
    expect(localStorage.getItem('bp_console_sound')).toBe('on')

    await user.click(screen.getByRole('button', { name: 'Sonido activo' }))

    expect(localStorage.getItem('bp_console_sound')).toBe('off')
    act(() => stream.onEvent({ type: 'order.created', data: { sound_cue: true } }))
    act(() => stream.onEvent({ type: 'alert.raised', data: { kind: 'late_order' } }))
    expect(FakeAudio.plays).toBe(0)
  })

  it('plays a sound and reloads the board for a late order alert', async () => {
    stubApi({ 'GET /api/v1/console/orders': [json(BOARD), json(BOARD)] })
    const { user } = openConsole()
    await screen.findByText('#44')
    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))

    expect(within(column('Nuevos')).queryByText('Retrasado')).toBeNull()

    act(() =>
      stream.onEvent({ type: 'alert.raised', data: { kind: 'late_order', order_id: 'o44' } }),
    )

    await waitFor(() => expect(boardCalls()).toBe(2))
    expect(within(column('Nuevos')).getByText('Retrasado')).toBeTruthy()
    expect(FakeAudio.plays).toBe(3)
  })

  it('ignores an alert it does not know', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    const { user } = openConsole()
    await screen.findByText('#44')
    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))

    act(() => stream.onEvent({ type: 'alert.raised', data: { kind: 'other' } }))
    act(() => stream.onEvent({ type: 'alert.raised' }))
    act(() => stream.onEvent({ type: 'alert.raised', data: { kind: 'late_order' } }))

    expect(FakeAudio.plays).toBe(0)
    expect(within(column('Nuevos')).queryByText('Retrasado')).toBeNull()
    expect(boardCalls()).toBe(1)
  })

  it.each([
    ['low_stock', 'Un producto está por debajo de su mínimo de stock.'],
    ['print_failed', 'Una impresora no responde.'],
    ['data_request', 'Un cliente pide borrar sus datos.'],
  ])('shows and sounds the alert %s', async (kind, words) => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    const { user } = openConsole()
    await screen.findByText('#44')
    act(() => stream.onEvent({ type: 'alert.raised', data: { kind } }))
    expect(screen.getByText(words)).toBeTruthy()
    expect(FakeAudio.plays).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))
    act(() => stream.onEvent({ type: 'alert.raised', data: { kind } }))
    expect(FakeAudio.plays).toBeGreaterThan(0)
  })

  it('keeps quiet about new and late orders when the owner turned their sound off', async () => {
    const rule = (event: string) => ({
      id: event,
      event,
      channel: 'sound',
      threshold_min: event === 'order.late' ? 10 : 0,
      roles: ['owner'],
      enabled: false,
    })
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'GET /api/v1/alert-rules': json({
        rules: [rule('order.created'), rule('order.late')],
        quiet_hours: null,
      }),
    })
    const { user } = openConsole()
    await screen.findByText('#44')
    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))
    act(() => stream.onEvent({ type: 'order.items_sent' }))
    act(() =>
      stream.onEvent({ type: 'alert.raised', data: { kind: 'late_order', order_id: 'o44' } }),
    )
    expect(FakeAudio.plays).toBe(0)
  })

  it('shows a notice for a low rating', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    act(() =>
      stream.onEvent({ type: 'alert.raised', data: { kind: 'low_rating', number: 44, rating: 2 } }),
    )

    const notice = screen.getByText('El pedido #44 ha recibido una valoración de 2 de 5.')
    expect(notice.closest('[role="status"]')).toBeTruthy()
  })

  it.each([
    ['no number', { kind: 'low_rating', rating: 2 }],
    ['no rating', { kind: 'low_rating', number: 44 }],
    ['a number as text', { kind: 'low_rating', number: '44', rating: 2 }],
    ['a rating as text', { kind: 'low_rating', number: 44, rating: '2' }],
  ])('shows nothing for a low rating with %s', async (_name, data) => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    act(() => stream.onEvent({ type: 'alert.raised', data }))

    expect(screen.queryByText(/ha recibido una valoración/)).toBeNull()
  })

  const failPrint = (data: object) =>
    act(() =>
      stream.onEvent({
        type: 'print.failed',
        data: { printer_name: 'Cocina', error: 'printer_offline', pending_jobs: 2, ...data },
      }),
    )

  it('warns about a printer that fails until the warning is closed', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    const { user } = openConsole()
    await screen.findByText('#44')

    failPrint({})

    const text = 'Impresora de cocina sin conexión · 2 comandas sin imprimir'
    expect(screen.getByText(text).closest('[role="alert"]')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    expect(screen.queryByText(text)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cerrar aviso' })).toBeNull()
  })

  it('replaces the printer warning with a newer one', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    failPrint({})
    failPrint({ error: 'paper_out', pending_jobs: 3 })

    expect(screen.getByText('Impresora de cocina sin papel · 3 comandas sin imprimir')).toBeTruthy()
    expect(screen.queryByText(/sin conexión/)).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Cerrar aviso' })).toHaveLength(1)
  })

  it('shows markup in the name of a printer as text', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    failPrint({ printer_name: '<img src=x>' })

    expect(screen.getByText(/<img src=x> sin conexión/)).toBeTruthy()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })

  it('shows no printer warning for data it cannot read', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    act(() => stream.onEvent({ type: 'print.failed' }))

    expect(screen.queryByRole('button', { name: 'Cerrar aviso' })).toBeNull()
  })

  it('keeps the sound button when the tablet has no audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: 'Activar sonido' }))

    expect(screen.getByRole('button', { name: 'Activar sonido' })).toBeTruthy()
  })

  it('shows the paused banner from venue.status and hides it on resume', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() =>
      stream.onEvent({
        type: 'venue.status',
        data: { accepting_orders: false, paused_until: '2026-12-11T20:45:00.000Z' },
      }),
    )
    expect(screen.getByText('Pedidos online en pausa hasta las 21:45')).toBeTruthy()

    act(() =>
      stream.onEvent({
        type: 'venue.status',
        data: { accepting_orders: true, paused_until: null },
      }),
    )
    expect(screen.queryByText(/Pedidos online en pausa/)).toBeNull()
    expect(screen.getByText('Aceptando pedidos')).toBeTruthy()
  })

  it('shows a pause without an end time and ignores broken venue data', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() =>
      stream.onEvent({
        type: 'venue.status',
        data: { accepting_orders: false, paused_until: null },
      }),
    )
    expect(screen.getByText('Pedidos online en pausa')).toBeTruthy()

    act(() => stream.onEvent({ type: 'venue.status', data: 'broken' }))
    expect(screen.getByText('Pedidos online en pausa')).toBeTruthy()
  })

  it('starts with the pause the venue already has', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const base = createDashboardApi('mock')
    openConsole({
      api: {
        venueStatus: async () => ({
          ...(await base.venueStatus()),
          acceptingOrders: false,
          paused: true,
          pause: { until: '2026-12-11T20:45:00.000Z', reason: null, by: null },
        }),
      },
    })

    expect(await screen.findByText('Pedidos online en pausa hasta las 21:45')).toBeTruthy()
  })

  it('works without the first venue status', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole({ api: { venueStatus: async () => Promise.reject(new Error('down')) } })

    expect(await screen.findByText('No hay pedidos ahora mismo.')).toBeTruthy()
    expect(screen.getByText('Aceptando pedidos')).toBeTruthy()
  })

  it('counts sold-out products from menu.availability', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() =>
      stream.onEvent({
        type: 'menu.availability',
        data: { product_id: 'p1', is_available: false },
      }),
    )
    expect(screen.getByText('1 producto agotado')).toBeTruthy()
    act(() =>
      stream.onEvent({
        type: 'menu.availability',
        data: { product_id: 'p2', is_available: false },
      }),
    )
    expect(screen.getByText('2 productos agotados')).toBeTruthy()
    act(() =>
      stream.onEvent({ type: 'menu.availability', data: { product_id: 'p1', is_available: true } }),
    )
    act(() =>
      stream.onEvent({ type: 'menu.availability', data: { product_id: 'p2', is_available: true } }),
    )
    expect(screen.queryByText(/agotado/)).toBeNull()
  })

  it('while offline shows a banner, keeps the board and reloads on reconnect', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(BOARD) })
    openConsole()
    await screen.findByText('#44')

    act(() => stream.onStatus?.(false))
    expect(screen.getByText(/Sin conexión desde las .* la consola sigue funcionando$/)).toBeTruthy()
    expect(screen.getByText('Sin conexión')).toBeTruthy()
    expect(screen.getByText('#44')).toBeTruthy()

    act(() => stream.onStatus?.(true))
    expect(screen.queryByText(/Sin conexión desde/)).toBeNull()
    expect(screen.getByText('En línea')).toBeTruthy()
    await waitFor(() => expect(boardCalls()).toBe(2))
  })

  it('does not reload on the first connection', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    act(() => stream.onStatus?.(true))

    expect(boardCalls()).toBe(1)
  })

  it('shows a failure with a retry', async () => {
    stubApi({ 'GET /api/v1/console/orders': [json({}, 500), json(EMPTY)] })
    const { user } = openConsole()

    expect(await screen.findByText('No se pudo cargar. Inténtalo de nuevo.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('No hay pedidos ahora mismo.')).toBeTruthy()
  })

  it('shows no access when the board answers 403', async () => {
    stubApi({ 'GET /api/v1/console/orders': json({}, 403) })
    openConsole()

    expect(await screen.findByText('No tienes permiso para ver los pedidos.')).toBeTruthy()
  })

  it('sends an expired session to the sign-in page', async () => {
    stubApi({ 'GET /api/v1/console/orders': json({}, 401) })
    openConsole()

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('sends a visitor whose session is gone to the sign-in page', async () => {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { ApiError } = await import('../api/client')
    openConsole({ api: { me: async () => Promise.reject(new ApiError('unauthorized')) } })

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('refreshes the waiting minutes every minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })

    expect(boardCalls()).toBe(2)
  })

  it('shows the clock in Madrid', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-12-11T20:32:00.000Z') })
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    openConsole()

    expect(await screen.findByText('21:32')).toBeTruthy()
  })
  it('shows the shift strip only with shifts.manage', async () => {
    const shift = {
      id: 's1',
      business_date: '2026-12-11',
      status: 'open',
      opened_by: 'st',
      opened_by_name: 'Iria',
      opened_at: '2026-12-11T11:00:00.000Z',
      float_cents: 10000,
      totals: {
        cash_cents: 0,
        card_terminal_cents: 0,
        comped_cents: 0,
        cash_refunded_cents: 0,
        card_terminal_refunded_cents: 0,
      },
      expected_cash_cents: 10000,
      closed_by: null,
      closed_by_name: null,
      closed_at: null,
      counted_cash_cents: null,
      difference_cents: null,
      note: null,
    }
    const routes = {
      'GET /api/v1/console/orders': json(EMPTY),
      'GET /api/v1/shifts/current': json({ shift }),
    }
    stubApi(routes)
    openConsole()
    expect(await screen.findByText('Fondo 100,00 €')).toBeTruthy()
    cleanup()
    stubApi(routes)
    openConsole({ permissions: ['orders.view', 'console.status'] })
    await screen.findByText('No hay pedidos ahora mismo.')
    expect(screen.queryByRole('region', { name: 'Turno' })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => url === '/api/v1/shifts/current')).toBe(false)
  })

  it('shows the choices of a dish before its note, with HTML as text', async () => {
    const name = '<img src=x onerror=alert(1)>'
    const line = {
      name: 'Raxo',
      qty: 1,
      note: 'Sin sal',
      modifiers: [{ name: 'Dulce' }, { name }],
    }
    stubApi({
      'GET /api/v1/console/orders': json({ ...BOARD, new: [{ ...card(), lines: [line] }] }),
    })
    openConsole()
    const order = await screen.findByRole('article', { name: 'Pedido #44' })
    expect(within(order).getByText('+ Dulce')).toBeTruthy()
    expect(within(order).getByText(`+ ${name}`)).toBeTruthy()
    expect(order.querySelector('img')).toBeNull()
    expect(order.textContent).toMatch(/Raxo.*Dulce.*Sin sal/)
  })
})

describe('the pause after a dropped connection', () => {
  const PAUSED = 'Pedidos online en pausa hasta las 21:45'

  const venue = async (paused: boolean) => ({
    ...(await createDashboardApi('mock').venueStatus()),
    acceptingOrders: !paused,
    paused,
    pause: paused ? { until: '2026-12-11T20:45:00.000Z', reason: null, by: null } : null,
  })

  async function openWithVenue(first: boolean) {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const venueStatus = vi.fn<DashboardApi['venueStatus']>(() => venue(first))
    openConsole({ api: { venueStatus } })
    await screen.findByText('No hay pedidos ahora mismo.')
    await screen.findByText(first ? PAUSED : 'Aceptando pedidos')
    await settle()
    expect(venueStatus).toHaveBeenCalledTimes(1)
    return venueStatus
  }

  const reconnect = () => {
    act(() => stream.onStatus?.(false))
    act(() => stream.onStatus?.(true))
  }
  const resync = () => act(() => stream.onEvent({ type: 'resync' }))

  it.each([
    ['a reconnection', reconnect],
    ['a resync', resync],
  ])('shows a pause that began meanwhile after %s', async (_case, comeBack) => {
    const venueStatus = await openWithVenue(false)
    venueStatus.mockImplementation(() => venue(true))

    comeBack()

    expect(await screen.findByText(PAUSED)).toBeTruthy()
    expect(screen.getByText('Pausado')).toBeTruthy()
  })

  it.each([
    ['a reconnection', reconnect],
    ['a resync', resync],
  ])('hides a pause that ended meanwhile after %s', async (_case, comeBack) => {
    const venueStatus = await openWithVenue(true)
    venueStatus.mockImplementation(() => venue(false))

    comeBack()

    expect(await screen.findByText('Aceptando pedidos')).toBeTruthy()
    expect(screen.queryByText(/Pedidos online en pausa/)).toBeNull()
  })

  it('keeps the pause already shown when the second read fails', async () => {
    const venueStatus = await openWithVenue(true)
    venueStatus.mockRejectedValue(new Error('down'))

    reconnect()

    await waitFor(() => expect(venueStatus).toHaveBeenCalledTimes(2))
    await settle()
    expect(screen.getByText(PAUSED)).toBeTruthy()
  })

  it('does not read the venue status again on the first connection', async () => {
    const venueStatus = await openWithVenue(false)

    act(() => stream.onStatus?.(true))
    await settle()

    expect(venueStatus).toHaveBeenCalledTimes(1)
  })
})

describe('quick taps on the console', () => {
  const isDisabled = (name: string) =>
    (screen.getByRole('button', { name }) as HTMLButtonElement).disabled
  const TWO_NEW = { ...EMPTY, new: [card(), card({ id: 'o45', number: '45' })] }
  const START_44 = 'Empezar a preparar #44'
  const START_45 = 'Empezar a preparar #45'

  it('sends one move while the first one of the same order is unanswered', async () => {
    const first = heldAnswer()
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o44/status': [first.answer, json({})],
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: START_44 }))
    await user.click(await screen.findByRole('button', { name: 'Marcar listo #44' }))
    await settle()
    expect(movesOf('o44')).toEqual([{ to: 'preparing' }])
    expect(within(column('Preparando')).getByText('#44')).toBeTruthy()
    expect(isDisabled('Marcar listo #44')).toBe(true)
    expect(isDisabled('Marcar listo #42')).toBe(false)
    expect(isDisabled('Entregado #41')).toBe(false)

    first.release()
    await settle()
    expect(isDisabled('Marcar listo #44')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Marcar listo #44' }))

    await waitFor(() => expect(movesOf('o44')).toEqual([{ to: 'preparing' }, { to: 'ready' }]))
    expect(await within(column('Listos')).findByText('#44')).toBeTruthy()
  })

  it.each([
    ['fails', 500, 'No se pudo mover el pedido #44. Inténtalo de nuevo.'],
    ['is refused', 409, 'Otro dispositivo ya ha movido el pedido #44.'],
  ])('lets the order move again after its first move %s', async (_case, status, words) => {
    stubApi({
      'GET /api/v1/console/orders': json(BOARD),
      'POST /api/v1/orders/o44/status': [
        json({ error: { code: 'invalid_transition' } }, status),
        json({}),
      ],
    })
    const { user } = openConsole()
    await user.click(await screen.findByRole('button', { name: START_44 }))
    await screen.findByText(words)
    await settle()
    expect(isDisabled(START_44)).toBe(false)

    await user.click(screen.getByRole('button', { name: START_44 }))

    await waitFor(() => expect(movesOf('o44')).toEqual([{ to: 'preparing' }, { to: 'preparing' }]))
    expect(await within(column('Preparando')).findByText('#44')).toBeTruthy()
  })

  it('ignores the second click of a double click on the order that slid into its place', async () => {
    stubApi({
      'GET /api/v1/console/orders': json(TWO_NEW),
      'POST /api/v1/orders/o44/status': json({}),
      'POST /api/v1/orders/o45/status': json({}),
    })
    openConsole()
    fireEvent.click(await screen.findByRole('button', { name: START_44 }), { detail: 1 })
    await within(column('Preparando')).findByText('#44')

    fireEvent.click(screen.getByRole('button', { name: START_45 }), { detail: 2 })
    await settle()
    expect(movesOf('o45')).toEqual([])
    expect(within(column('Nuevos')).getByText('#45')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: START_45 }), { detail: 1 })
    await waitFor(() => expect(movesOf('o45')).toEqual([{ to: 'preparing' }]))
    expect(await within(column('Preparando')).findByText('#45')).toBeTruthy()
  })

  it('moves another order while the first one is unanswered', async () => {
    const first = heldAnswer()
    stubApi({
      'GET /api/v1/console/orders': json(TWO_NEW),
      'POST /api/v1/orders/o44/status': first.answer,
      'POST /api/v1/orders/o45/status': json({}),
    })
    const { user } = openConsole()

    await user.click(await screen.findByRole('button', { name: START_44 }))
    await user.click(await screen.findByRole('button', { name: START_45 }))

    await waitFor(() => expect(movesOf('o45')).toEqual([{ to: 'preparing' }]))
    first.release()
    await settle()
    expect(within(column('Preparando')).getByText('#44')).toBeTruthy()
    expect(within(column('Preparando')).getByText('#45')).toBeTruthy()
  })
})

describe('the calls of the tables', () => {
  const callFrom = (label: unknown, kind: string) =>
    act(() =>
      stream.onEvent({
        type: 'table.called',
        data: { table_id: `t-${String(label)}`, table_label: label, kind },
      }),
    )
  const attended = (text: string) => screen.queryByRole('button', { name: `Atendido: ${text}` })
  const WAITER = 'Mesa 4: llama al camarero'
  const BILL = 'Mesa 4: pide la cuenta'

  async function openEmpty() {
    stubApi({ 'GET /api/v1/console/orders': json(EMPTY) })
    const { user } = openConsole()
    await screen.findByText('No hay pedidos ahora mismo.')
    return user
  }

  it('shows each call as an alert until it is attended', async () => {
    const user = await openEmpty()

    callFrom('4', 'waiter')
    callFrom('4', 'bill')
    callFrom('7', 'bill')

    expect(screen.getByText(WAITER).closest('[role="alert"]')).toBeTruthy()
    expect(attended(WAITER)?.textContent).toBe('Atendido')
    await user.click(attended(BILL)!)
    expect(screen.queryByText(BILL)).toBeNull()
    expect(screen.getByText(WAITER)).toBeTruthy()

    await user.click(attended(WAITER)!)
    await user.click(attended('Mesa 7: pide la cuenta')!)
    expect(screen.queryByRole('button', { name: /^Atendido/ })).toBeNull()
  })

  it('shows the same call twice as one line, and again once it was attended', async () => {
    const user = await openEmpty()

    callFrom('4', 'bill')
    callFrom('4', 'bill')
    expect(screen.getAllByText(BILL)).toHaveLength(1)

    await user.click(attended(BILL)!)
    callFrom('4', 'bill')
    expect(screen.getAllByText(BILL)).toHaveLength(1)
  })

  it('does not reload the board', async () => {
    await openEmpty()
    const before = boardCalls()

    callFrom('4', 'waiter')
    await settle()

    expect(boardCalls()).toBe(before)
  })

  it('sounds only while the sound is on', async () => {
    const user = await openEmpty()

    callFrom('4', 'waiter')
    expect(FakeAudio.plays).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))
    callFrom('7', 'waiter')
    expect(FakeAudio.plays).toBeGreaterThan(0)
  })

  it('ignores data it cannot read, without a sound', async () => {
    const user = await openEmpty()
    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))

    callFrom(4, 'waiter')
    callFrom('4', 'manager')
    act(() => stream.onEvent({ type: 'table.called' }))

    expect(screen.queryByRole('button', { name: /^Atendido/ })).toBeNull()
    expect(FakeAudio.plays).toBe(0)
  })

  it('shows markup in a label as text', async () => {
    await openEmpty()

    callFrom('<img src=x>', 'bill')

    expect(screen.getByText('Mesa <img src=x>: pide la cuenta')).toBeTruthy()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })
})
