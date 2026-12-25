// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import 'fake-indexeddb/auto'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { createDashboardApi } from '../api/client'
import { DashboardServices, type StreamConnect } from '../api/services'
import { ConsolePage } from './ConsolePage'
import { addMove, readMoves } from './offline/queue'

const BOARD = 'GET /api/v1/console/orders'
const SYNC = 'POST /api/v1/sync'
const MOVE = 'POST /api/v1/orders/o44/status'
/** The till and the table bills, which this file does not look at. */
const AROUND = {
  'GET /api/v1/shifts/current': ok({ shift: null }),
  'GET /api/v1/staff/orders': ok({ tickets: [] }),
}
const card = (id: string, number: string, status: string) => ({
  id,
  number,
  status,
  channel: 'app',
  customer_name: 'Pablo',
  is_asap: true,
  pickup_at: null,
  placed_at: '2026-12-24T20:20:00.000Z',
  total_cents: 1600,
  minutes_waiting: 2,
  late: false,
  table_label: null,
  lines: [],
})
const NEW = {
  business_date: '2026-12-24',
  new: [card('o44', '44', 'new')],
  preparing: [],
  ready: [],
}
const PREPARING = { ...NEW, new: [], preparing: [card('o44', '44', 'preparing')] }

let stream: Parameters<StreamConnect>[0]
const goOffline = () => act(() => stream.onStatus?.(false))
const goOnline = () => act(() => stream.onStatus?.(true))
const inColumn = (name: string) => within(screen.getByRole('region', { name }))
const waiting = () => within(screen.getByRole('complementary', { name: 'Cambios sin conexión' }))
const tap = (name: string) => screen.findByRole('button', { name })
/** The network is gone: every call fails. */
const cutNetwork = () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))

async function openConsole() {
  const connect: StreamConnect = (handlers) => {
    stream = handlers
    return () => {}
  }
  const element = (
    <DashboardServices.Provider value={{ api: createDashboardApi('mock'), connect }}>
      <ConsolePage />
    </DashboardServices.Provider>
  )
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element }])} />)
  await screen.findByText('#44')
  return userEvent.setup()
}

beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the console without network', () => {
  it('keeps the taps, moves the cards, and sends them in order when it is back', async () => {
    const { routes, sent } = stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    const user = await openConsole()
    goOffline()
    await user.click(await tap('Empezar a preparar #44'))
    await user.click(await tap('Marcar listo #44'))
    expect(await inColumn('Listos').findByText('#44')).toBeTruthy()
    expect(screen.getByText(/la consola sigue funcionando y guarda 2 cambios/)).toBeTruthy()
    expect(waiting().getByText('Pendiente de enviar · 2')).toBeTruthy()
    expect(waiting().getByText('#44 → Preparando')).toBeTruthy()
    expect(waiting().getAllByText('En cola')).toHaveLength(2)
    expect(sent(SYNC)).toHaveLength(0)
    expect(sent(MOVE)).toHaveLength(0)

    const [first, second] = await readMoves()
    routes[SYNC] = ok({
      results: [
        { id: first.id, result: 'applied', status: 'preparing' },
        { id: second.id, result: 'applied', status: 'ready' },
      ],
    })
    goOnline()
    expect(await screen.findByText('2 cambios enviados · 0 conflictos')).toBeTruthy()
    expect(sent(SYNC)).toMatchObject([{ ops: [{ to: 'preparing' }, { to: 'ready' }] }])
    expect(await readMoves()).toEqual([])

    await user.click(await tap('Entendido'))
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('keeps one move for two quick taps on the same button', async () => {
    stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    await openConsole()
    goOffline()
    const start = await tap('Empezar a preparar #44')
    fireEvent.click(start)
    fireEvent.click(start)
    expect(await screen.findByText('Pendiente de enviar · 1')).toBeTruthy()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(await readMoves()).toHaveLength(1)
    expect(screen.getByText('Pendiente de enviar · 1')).toBeTruthy()
  })

  it('lets the next step be tapped once the first tap is kept', async () => {
    stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    const user = await openConsole()
    goOffline()
    await user.click(await tap('Empezar a preparar #44'))
    expect(await screen.findByText('Pendiente de enviar · 1')).toBeTruthy()
    const next = await tap('Marcar listo #44')
    await waitFor(() => expect((next as HTMLButtonElement).disabled).toBe(false))

    await user.click(next)

    expect(await screen.findByText('Pendiente de enviar · 2')).toBeTruthy()
    expect(await readMoves()).toMatchObject([
      { order_id: 'o44', to: 'preparing' },
      { order_id: 'o44', to: 'ready' },
    ])
  })

  it('says what stays when another device was first', async () => {
    const { routes } = stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    const user = await openConsole()
    goOffline()
    await user.click(await tap('Empezar a preparar #44'))
    await screen.findByText(/guarda 1 cambio$/)
    const [move] = await readMoves()
    routes[SYNC] = ok({ results: [{ id: move.id, result: 'conflict', status: 'collected' }] })
    routes[BOARD] = ok({ ...NEW, new: [] })
    goOnline()
    expect(
      await screen.findByText(
        '#44 ya estaba en Recogido en otro dispositivo: se mantiene Recogido.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('0 cambios enviados · 1 conflicto')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('#44')).toBeNull())
  })

  it('says when an order cannot change any more', async () => {
    const { routes } = stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    const user = await openConsole()
    goOffline()
    await user.click(await tap('Empezar a preparar #44'))
    await screen.findByText(/guarda 1 cambio$/)
    const [move] = await readMoves()
    routes[SYNC] = ok({ results: [{ id: move.id, result: 'conflict', status: null }] })
    goOnline()
    expect(await screen.findByText('#44 ya no se puede cambiar.')).toBeTruthy()
  })

  it('keeps a tap that found no network while the stream was still open, and tries again', async () => {
    const { routes, sent } = stubPanelApi({
      ...AROUND,
      [BOARD]: ok(NEW),
      [SYNC]: refused(500, 'internal'),
    })
    const online = globalThis.fetch
    const user = await openConsole()
    cutNetwork()
    await user.click(await tap('Empezar a preparar #44'))
    expect(await screen.findByText('Pendiente de enviar · 1')).toBeTruthy()
    expect(await inColumn('Preparando').findByText('#44')).toBeTruthy()

    vi.stubGlobal('fetch', online)
    goOffline()
    const [move] = await readMoves()
    routes[SYNC] = ok({ results: [{ id: move.id, result: 'applied', status: 'preparing' }] })
    routes[BOARD] = ok(PREPARING)
    await user.click(await tap('Reintentar'))
    expect(await screen.findByText('1 cambio enviado · 0 conflictos')).toBeTruthy()
    expect(sent(SYNC).length).toBeGreaterThan(0)
  })

  it('tries again by itself every ten seconds', async () => {
    const { routes, sent } = stubPanelApi({
      ...AROUND,
      [BOARD]: ok(NEW),
      [SYNC]: refused(500, 'internal'),
    })
    await addMove({
      id: 'kept',
      order_id: 'o44',
      to: 'preparing',
      tapped_at: '2026-12-24T20:29:00.000Z',
      number: '44',
      by: 'Iria',
    })
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setInterval', 'clearInterval'] })
    try {
      await openConsole()
      goOffline()
      expect(await screen.findByText(/20:29|21:29/)).toBeTruthy()
      const before = sent(SYNC).length
      routes[SYNC] = ok({ results: [{ id: 'kept', result: 'applied', status: 'preparing' }] })
      for (let second = 0; second < 11; second += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000)
        })
      }
      expect(await screen.findByText('1 cambio enviado · 0 conflictos')).toBeTruthy()
      expect(sent(SYNC).length).toBeGreaterThan(before)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the board on the screen when a reload finds no network', async () => {
    stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    await openConsole()
    cutNetwork()
    act(() => stream.onEvent({ type: 'resync' }))
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByText('#44')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar cuentas' })).toBeNull()
  })

  it('says so when the tablet cannot keep the tap', async () => {
    stubPanelApi({ ...AROUND, [BOARD]: ok(NEW) })
    const user = await openConsole()
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('private mode')
      },
    })
    goOffline()
    await user.click(await tap('Empezar a preparar #44'))
    expect(await screen.findByText('No se pudo guardar el cambio del pedido #44.')).toBeTruthy()
    expect(inColumn('Nuevos').getByText('#44')).toBeTruthy()
  })
})
