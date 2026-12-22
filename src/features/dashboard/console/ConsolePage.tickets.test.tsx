// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  BAR_TICKET,
  PHONE_TICKET,
  refusal,
  stubTakeOrderApi,
  TICKET,
} from '../../../test/take-order-api'
import { CONSOLE_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { createDashboardApi, type DashboardApi } from '../api/client'
import { ALL_PERMISSIONS } from '../api/permissions'
import { DashboardServices, type StreamConnect } from '../api/services'
import type { StreamEvent } from '../console-stream'
import { ConsolePage } from './ConsolePage'

const TICKETS = 'GET /api/v1/staff/orders'
const TABLES = 'GET /api/v1/tables'
const BOARD = 'GET /api/v1/console/orders'
const SERVE = 'POST /api/v1/orders/t1/items/l1/served'
const EMPTY_TEXT = 'No hay pedidos ahora mismo.'
const LOAD_FAILED = 'No se pudieron cargar las cuentas de mesa.'
const SERVE_BUTTON = 'Marcar servido: Croquetas · Ración'
const SENT_AT = '2026-11-20T12:20:00.000Z'

const [croquetas] = TICKET.lines
const sentLine = { ...croquetas, note: 'Sin sal', sent_at: SENT_AT }
const unsentLine = { ...croquetas, id: 'l5', name: 'Flan' }
const voidedLine = { ...sentLine, id: 'l6', voided_at: SENT_AT }

const SENT_TICKET = { ...TICKET, lines: [sentLine, unsentLine] }
const SERVED_TICKET = { ...TICKET, lines: [{ ...sentLine, served_at: SENT_AT }] }

const EMPTY_BOARD = { business_date: '2026-11-20', new: [], preparing: [], ready: [] }
const PICKUP = {
  id: 'o44',
  number: '44',
  channel: 'app',
  status: 'new',
  customer_name: 'Pablo',
  is_asap: true,
  pickup_at: null,
  placed_at: '2026-11-20T12:00:00.000Z',
  total_cents: 1600,
  minutes_waiting: 2,
  late: false,
  table_label: null,
  lines: [],
}

type Answer = () => Response | Promise<Response>

/** Gives each answer once, then repeats the last one. */
function inOrder(...answers: Answer[]): Answer {
  return () => (answers.length > 1 ? answers.shift()! : answers[0])()
}

let fetcher: ReturnType<typeof stubTakeOrderApi>

function stubApi(overrides: Record<string, Answer> = {}) {
  fetcher = stubTakeOrderApi({
    'GET /api/v1/shifts/current': json({ shift: null }),
    [BOARD]: json(EMPTY_BOARD),
    [TICKETS]: json({ tickets: [SENT_TICKET] }),
    ...overrides,
  })
}

const calls = (route: string) =>
  fetcher.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === route).length

let stream: { onEvent: (event: StreamEvent) => void; onStatus?: (online: boolean) => void }

function openConsole(permissions: string[] = [...ALL_PERMISSIONS]) {
  const base = createDashboardApi('mock')
  const api: DashboardApi = { ...base, me: async () => ({ ...(await base.me()), permissions }) }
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
    ],
    { initialEntries: [CONSOLE_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

const findTicket = (number: string) => screen.findByRole('article', { name: `Cuenta #${number}` })
const region = () => screen.queryByRole('region', { name: 'Mesas y barra' })
const serveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: SERVE_BUTTON })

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
})

describe('ConsolePage staff tickets', () => {
  it('shows the sent tickets above the columns, oldest first', async () => {
    stubApi({ [TICKETS]: json({ tickets: [PHONE_TICKET, BAR_TICKET, SENT_TICKET] }) })
    openConsole()

    await findTicket('12')
    const section = region()!
    const names = within(section)
      .getAllByRole('article')
      .map((article) => article.getAttribute('aria-label'))
    expect(names).toEqual(['Cuenta #12', 'Cuenta #13'])
    const column = await screen.findByRole('region', { name: 'Nuevos' })
    expect(section.compareDocumentPosition(column)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows the number, the table, the quantity and the note, without unsent lines', async () => {
    stubApi()
    openConsole()

    const ticket = await findTicket('12')
    await waitFor(() => expect(ticket.textContent).toContain('Mesa 4'))
    expect(ticket.textContent).toContain('#12')
    expect(ticket.textContent).toContain('2× Croquetas · Ración')
    expect(ticket.textContent).toContain('Sin sal')
    expect(ticket.textContent).not.toContain('Flan')
  })

  it('marks served lines with words and hides voided ones', async () => {
    stubApi({ [TICKETS]: json({ tickets: [BAR_TICKET] }) })
    openConsole()

    const ticket = await findTicket('13')
    expect(ticket.textContent).toContain('Barra')
    expect(ticket.textContent).toContain('1× Pulpo')
    expect(ticket.textContent).not.toContain('Tortilla')
    expect(within(ticket).getAllByText('Servido')).toHaveLength(1)
    expect(within(ticket).getByRole('button', { name: 'Marcar servido: Caña' })).toBeTruthy()
    expect(within(ticket).queryByRole('button', { name: 'Marcar servido: Pulpo' })).toBeNull()
  })

  it('shows no region and the empty text when no ticket has a live sent line', async () => {
    const tickets = [PHONE_TICKET, { ...TICKET, lines: [unsentLine, voidedLine] }]
    stubApi({ [TICKETS]: json({ tickets }) })
    openConsole()

    expect(await screen.findByText(EMPTY_TEXT)).toBeTruthy()
    await waitFor(() => expect(calls(TICKETS)).toBe(1))
    expect(region()).toBeNull()
  })

  it('hides the empty text while a ticket is shown', async () => {
    stubApi()
    openConsole()

    await findTicket('12')
    await screen.findByRole('region', { name: 'Nuevos' })
    expect(screen.queryByText(EMPTY_TEXT)).toBeNull()
  })

  it('asks for no tickets or tables without orders.take', async () => {
    stubApi()
    openConsole(ALL_PERMISSIONS.filter((permission) => permission !== 'orders.take'))

    expect(await screen.findByText(EMPTY_TEXT)).toBeTruthy()
    expect(calls(TICKETS) + calls(TABLES)).toBe(0)
    expect(region()).toBeNull()
  })

  it('asks for no tickets or tables without orders.view', async () => {
    stubApi()
    openConsole(['orders.take'])

    expect(await screen.findByText('No tienes permiso para ver los pedidos.')).toBeTruthy()
    expect(calls(TICKETS) + calls(TABLES)).toBe(0)
    expect(region()).toBeNull()
  })

  it('shows the tickets without buttons to a person who can only look', async () => {
    stubApi()
    openConsole(['orders.view', 'orders.take'])

    expect(within(await findTicket('12')).queryAllByRole('button')).toHaveLength(0)
  })

  it('marks a line served once on a double tap and shows the answered ticket', async () => {
    let answer: (response: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => {
      answer = resolve
    })
    stubApi({
      [TICKETS]: json({ tickets: [BAR_TICKET, SENT_TICKET] }),
      [SERVE]: () => pending,
    })
    const user = openConsole()
    await findTicket('12')

    await user.dblClick(serveButton())
    expect(serveButton().disabled).toBe(true)
    expect(calls(SERVE)).toBe(1)

    await act(async () => answer(await json(SERVED_TICKET)()))
    expect(await within(await findTicket('12')).findByText('Servido')).toBeTruthy()
    expect(screen.queryByRole('button', { name: SERVE_BUTTON })).toBeNull()
    expect(await findTicket('13')).toBeTruthy()
    expect(calls(TICKETS)).toBe(1)
  })

  it('disables serving while offline', async () => {
    stubApi()
    openConsole()
    await findTicket('12')

    act(() => stream.onStatus?.(false))
    expect(serveButton().disabled).toBe(true)

    act(() => stream.onStatus?.(true))
    await waitFor(() => expect(serveButton().disabled).toBe(false))
  })

  it.each([
    [404, 'not_found'],
    [409, 'invalid_transition'],
  ])('reloads the tickets when serving is refused with %s', async (status, code) => {
    stubApi({
      [TICKETS]: inOrder(json({ tickets: [SENT_TICKET] }), json({ tickets: [SERVED_TICKET] })),
      [SERVE]: refusal(status, code),
    })
    const user = openConsole()
    await findTicket('12')

    await user.click(serveButton())

    const notice = await screen.findByText('La cuenta #12 ha cambiado. Se ha actualizado.')
    expect(notice.getAttribute('role')).toBe('status')
    expect(await within(await findTicket('12')).findByText('Servido')).toBeTruthy()
  })

  it.each<[string, Answer]>([
    ['the server fails', json({}, 500)],
    ['the network fails', () => Promise.reject(new TypeError('offline'))],
  ])('keeps the line unserved when %s', async (_case, answer) => {
    stubApi({ [SERVE]: answer })
    const user = openConsole()
    await findTicket('12')

    await user.click(serveButton())

    const notice = await screen.findByText(
      'No se pudo marcar el plato de la cuenta #12. Inténtalo de nuevo.',
    )
    expect(notice.getAttribute('role')).toBe('status')
    expect(serveButton().disabled).toBe(false)
    expect(screen.queryByText('Servido')).toBeNull()
  })

  it('opens the bill of a ticket and reloads the tickets after a payment', async () => {
    const bill = {
      order_id: 't1',
      total_cents: 1300,
      paid_cents: 0,
      comped_cents: 0,
      due_cents: 1300,
      items: [],
      comps: [],
      split: null,
    }
    const payment = {
      id: 'p1',
      method: 'card_terminal',
      amount_cents: 1300,
      change_cents: 0,
      refunded_cents: 0,
      split_part_id: null,
    }
    stubApi({
      'GET /api/v1/orders/t1/bill': json(bill),
      'POST /api/v1/orders/t1/payments': json(payment, 201),
    })
    const user = openConsole()
    await findTicket('12')

    await user.click(screen.getByRole('button', { name: 'Cobrar cuenta #12' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cobrar #12' })
    await user.click(await within(dialog).findByRole('button', { name: 'Cobrar 13,00 €' }))
    await user.click(within(dialog).getByRole('tab', { name: 'Tarjeta' }))
    expect(calls(TICKETS)).toBe(1)
    await user.click(within(dialog).getByRole('button', { name: 'Cobrar 13,00 €' }))

    await waitFor(() => expect(calls(TICKETS)).toBeGreaterThan(1))
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each<StreamEvent['type']>([
    'order.created',
    'order.status_changed',
    'order.items_sent',
    'resync',
  ])('reloads the tickets and the board on %s', async (type) => {
    stubApi({
      [TICKETS]: inOrder(json({ tickets: [] }), json({ tickets: [SENT_TICKET] })),
    })
    openConsole()
    await screen.findByText(EMPTY_TEXT)
    await waitFor(() => expect(calls(TICKETS)).toBe(1))

    act(() => stream.onEvent({ type }))

    expect(await findTicket('12')).toBeTruthy()
    expect(calls(BOARD)).toBe(2)
  })

  it('plays the chime for dishes sent to the kitchen only with the sound on', async () => {
    stubApi()
    const user = openConsole()
    await screen.findByRole('region', { name: 'Nuevos' })

    act(() => stream.onEvent({ type: 'order.items_sent' }))
    expect(FakeAudio.plays).toBe(0)

    await user.click(screen.getByRole('button', { name: 'Activar sonido' }))
    act(() => stream.onEvent({ type: 'order.items_sent' }))
    expect(FakeAudio.plays).toBe(2)
  })

  it.each<[string, Answer]>([
    ['the server fails', json({}, 500)],
    ['the answer is broken', json({ tickets: [{ id: 't1' }] })],
  ])('keeps the pickup board and offers a retry when %s', async (_case, answer) => {
    stubApi({
      [BOARD]: json({ ...EMPTY_BOARD, new: [PICKUP] }),
      [TICKETS]: inOrder(answer, json({ tickets: [SENT_TICKET] })),
    })
    const user = openConsole()

    expect((await screen.findByRole('alert')).textContent).toContain(LOAD_FAILED)
    expect(await screen.findByRole('button', { name: 'Empezar a preparar #44' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Reintentar cuentas' }))

    expect(await findTicket('12')).toBeTruthy()
    expect(screen.queryByText(LOAD_FAILED)).toBeNull()
  })

  it('sends an expired session to the sign-in page', async () => {
    stubApi({ [TICKETS]: json({}, 401) })
    openConsole()

    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('names a table ticket "Mesa" when the tables do not load', async () => {
    stubApi({ [TABLES]: json({}, 500) })
    openConsole()

    const ticket = await findTicket('12')
    await waitFor(() => expect(calls(TABLES)).toBe(1))
    expect(ticket.textContent).toContain('Mesa')
    expect(ticket.textContent).not.toContain('Mesa 4')
    expect(screen.queryByText(LOAD_FAILED)).toBeNull()
  })

  it('shows the choices of a dish before its note', async () => {
    const line = { ...sentLine, modifiers: [{ name: 'Dulce' }, { name: 'Queso' }] }
    stubApi({ [TICKETS]: json({ tickets: [{ ...TICKET, lines: [line] }] }) })
    openConsole()

    const ticket = await findTicket('12')
    expect(within(ticket).getByText('+ Dulce')).toBeTruthy()
    expect(ticket.textContent).toMatch(/Croquetas.*Dulce.*Queso.*Sin sal/)
  })
})
