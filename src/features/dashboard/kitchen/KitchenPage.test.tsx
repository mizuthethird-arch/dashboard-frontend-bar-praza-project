// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { LOGIN_ROUTE } from '../../auth/routes'
import { createDashboardApi } from '../api/client'
import { DashboardServices, type StreamConnect } from '../api/services'
import { KitchenPage } from './KitchenPage'

const STATIONS = 'GET /api/v1/stations'
const KITCHEN = 'GET /api/v1/stations/kitchen/queue'
const BAR = 'GET /api/v1/stations/bar/queue'
const NOW = new Date('2026-12-23T20:20:00.000Z')
const LINE = { id: 'l1', name: 'Pulpo', qty: 2, note: null, modifiers: [], routed: true }
const TICKET = {
  id: 't1',
  number: '41',
  channel: 'dine_in',
  table_label: '7',
  sent_at: '2026-12-23T20:01:00.000Z',
  ready_at: null,
  ready_by: null,
  lines: [LINE, { ...LINE, id: 'l2', name: 'Hielo', qty: 1, note: 'Aparte', routed: false }],
}
const DRINK = {
  ...TICKET,
  table_label: null,
  channel: 'phone',
  number: '42',
  sent_at: '2026-12-23T20:19:30.000Z',
  lines: [{ ...LINE, id: 'l3', name: 'Albariño', modifiers: ['Copa grande'] }],
}
const READY = { ...DRINK, id: 't0', ready_at: '2026-12-23T20:17:00.000Z', ready_by: 'Brais' }
const queue = (tickets: object[], recent: object[] = []) => ok({ tickets, recent })
const ROUTES = {
  [STATIONS]: ok({
    stations: [
      { id: 'kitchen', name: 'Cocina', kind: 'kitchen' },
      { id: 'bar', name: 'Barra', kind: 'bar' },
    ],
    routes: [],
  }),
  [KITCHEN]: queue([TICKET]),
  [BAR]: queue([DRINK], [READY]),
}

let stream: Parameters<StreamConnect>[0]
const stopped = vi.fn()

function open(routes: Parameters<typeof stubPanelApi>[0] = {}, permissions?: string[]) {
  const api = stubPanelApi({ ...ROUTES, ...routes })
  const base = createDashboardApi('mock')
  const me = async () => {
    const person = await base.me()
    return { ...person, permissions: permissions ?? ['orders.view', 'console.status'] }
  }
  const connect: StreamConnect = (handlers) => {
    stream = handlers
    return stopped
  }
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <DashboardServices.Provider value={{ api: { ...base, me }, connect }}>
          <KitchenPage />
        </DashboardServices.Provider>
      ),
    },
    { path: LOGIN_ROUTE, element: <p>Login page</p> },
  ])
  render(<RouterProvider router={router} />)
  return { ...api, user: userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the kitchen display', () => {
  it('has one theme button in the page header', async () => {
    open()
    await screen.findByRole('article', { name: 'Comanda #41, Cocina' })
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!
    expect(within(header).getAllByRole('button', { name: /Activar modo/ })).toHaveLength(1)
  })

  it('shows every station, with the late ticket and the line without a station', async () => {
    open()
    const card = within(await screen.findByRole('article', { name: 'Comanda #41, Cocina' }))
    expect(card.getByText('Mesa 7')).toBeTruthy()
    expect(card.getByText('Retrasado')).toBeTruthy()
    expect(card.getByText(/^19:0/)).toBeTruthy()
    expect(card.getByText('Aparte')).toBeTruthy()
    expect(card.getByText(/Sin estación/)).toBeTruthy()
    expect(screen.getByText('Copa grande')).toBeTruthy()
    expect(button('Todas').getAttribute('aria-pressed')).toBe('true')
  })

  it('keeps to the station picked on this tablet, also after opening again', async () => {
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: 'Barra · 1' }))
    expect(screen.queryByRole('article', { name: /Cocina/ })).toBeNull()
    cleanup()
    open()
    expect(await screen.findByRole('article', { name: 'Comanda #42, Barra' })).toBeTruthy()
    expect(screen.queryByRole('article', { name: /Cocina/ })).toBeNull()
  })

  it('marks a ticket ready on its station, and brings it back', async () => {
    const BUMP = 'POST /api/v1/stations/kitchen/tickets/t1/bump'
    const RECALL = 'POST /api/v1/stations/kitchen/tickets/t1/recall'
    const { routes, sent, user } = open({ [BUMP]: ok(), [RECALL]: ok() })
    await screen.findByRole('article', { name: 'Comanda #41, Cocina' })
    routes[KITCHEN] = queue([])
    await user.click(button('Listo #41, Cocina'))
    expect(await screen.findByText('#41 listo en Cocina.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('article', { name: /#41/ })).toBeNull())
    expect(screen.getByRole('article', { name: 'Comanda #42, Barra' })).toBeTruthy()

    await user.click(button('Deshacer'))
    expect(await screen.findByText('#41 vuelve a la pantalla.')).toBeTruthy()
    expect([sent(BUMP), sent(RECALL)].map((calls) => calls.length)).toEqual([1, 1])
  })

  it('brings back a ticket of the last half hour', async () => {
    const RECALL = 'POST /api/v1/stations/bar/tickets/t0/recall'
    const { sent, user } = open({ [RECALL]: ok() })
    await screen.findByRole('article', { name: /#42/ })
    await user.click(button('Recuperar'))
    expect(screen.getByText('Listo hace 3 min · Brais · Barra')).toBeTruthy()
    await user.click(button('Recuperar #42, Barra'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent(RECALL)).toHaveLength(1)
  })

  it('says when there is nothing to bring back', async () => {
    const { user } = open({ [BAR]: queue([DRINK]) })
    await screen.findByRole('article', { name: /#42/ })
    await user.click(button('Recuperar'))
    expect(screen.getByText(/No hay comandas listas/)).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('loads again on an event, on coming back online and every few seconds', async () => {
    const { routes, queries } = open()
    await screen.findByRole('article', { name: /#41/ })
    act(() => stream.onStatus?.(false))
    expect(screen.getByText('Sin conexión')).toBeTruthy()
    act(() => stream.onStatus?.(true))
    expect(screen.getByText('En línea')).toBeTruthy()
    routes[KITCHEN] = queue([])
    act(() => stream.onEvent({ type: 'order.items_sent' }))
    await waitFor(() => expect(screen.queryByRole('article', { name: /#41/ })).toBeNull())
    const before = queries(STATIONS).length
    await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(queries(STATIONS).length).toBeGreaterThan(before)
  })

  it('lets someone without console.status look but not mark', async () => {
    const { user } = open({}, ['orders.view'])
    await screen.findByRole('article', { name: /#41/ })
    expect(screen.queryByRole('button', { name: /^Listo/ })).toBeNull()
    await user.click(button('Recuperar'))
    expect(screen.queryByRole('button', { name: /^Recuperar #/ })).toBeNull()
  })

  it('says when there are no stations or nothing waits', async () => {
    open({ [STATIONS]: ok({ stations: [], routes: [] }) })
    expect(await screen.findByText(/Todavía no hay estaciones/)).toBeTruthy()
    cleanup()
    open({ [KITCHEN]: queue([]), [BAR]: queue([]) })
    expect(await screen.findByText('No hay nada pendiente.')).toBeTruthy()
  })

  it('offers a retry when it cannot load', async () => {
    const { routes, user } = open({ [KITCHEN]: refused(500, 'internal') })
    await screen.findByRole('button', { name: 'Reintentar' })
    routes[KITCHEN] = queue([TICKET])
    await user.click(button('Reintentar'))
    expect(await screen.findByRole('article', { name: /#41/ })).toBeTruthy()
  })

  it('sends a signed-out visitor to the login, and tells who may not see it', async () => {
    open({ [STATIONS]: refused(401, 'unauthorized') })
    expect(await screen.findByText('Login page')).toBeTruthy()
    cleanup()
    const { queries } = open({}, ['stock.manage'])
    expect(await screen.findByText('No tienes permiso para ver los pedidos.')).toBeTruthy()
    expect(queries(STATIONS)).toHaveLength(0)
  })
})
