// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { DAYS, PREVIOUS_SUMMARY, stubInformesApi, SUMMARY } from '../../../test/informes-api'
import { euro } from '../format'
import { InformesPage } from './InformesPage'

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-21T12:00:00+01:00') }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const eur = (cents: number) => euro(cents).replace(/\s/g, ' ')
const card = (name: string) => within(screen.getByRole('region', { name }))
const CURRENT = 'from=2026-11-15&to=2026-11-21'

async function openReport(overrides = {}, permissions?: string[]) {
  const fetcher = stubInformesApi(overrides)
  const user = openPage(<InformesPage />, permissions)
  await screen.findByRole('region', { name: 'Pedidos por día' })
  return { user, fetcher }
}

describe('InformesPage', () => {
  it('shows the period against the one before it', async () => {
    await openReport()
    expect(screen.getByRole('heading', { name: 'Informes' })).toBeTruthy()
    expect(screen.getByText('Informes · 15–21 nov vs. 8–14 nov')).toBeTruthy()
    expect(screen.getByRole('button', { name: '7 días' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('shows the four figures with their change', async () => {
    await openReport()
    expect(card('Pedidos').getByText('251')).toBeTruthy()
    expect(card('Pedidos').getByText('+12 %')).toBeTruthy()
    expect(card('Ventas').getByText(eur(SUMMARY.revenue_cents))).toBeTruthy()
    expect(card('Ventas').getByText('+9 %')).toBeTruthy()
    expect(card('Ticket medio').getByText(eur(1278))).toBeTruthy()
    expect(card('Ticket medio').getByText('−2 %')).toBeTruthy()
    expect(card('A tiempo').getByText('92 %')).toBeTruthy()
    expect(card('A tiempo').getByText('+3 pts · 19 retrasados')).toBeTruthy()
    expect(PREVIOUS_SUMMARY.orders).toBe(224)
  })

  it('shows a dash when the ticket or the on-time share has no value', async () => {
    await openReport({
      [`/api/v1/reports/summary?${CURRENT}`]: json({
        ...SUMMARY,
        average_ticket_cents: null,
        on_time_pct: null,
      }),
    })
    expect(card('Ticket medio').getByText('—')).toBeTruthy()
    expect(card('A tiempo').getByText('—')).toBeTruthy()
  })

  it('draws the orders of each day and names the best one', async () => {
    await openReport()
    const days = card('Pedidos por día')
    expect(days.getByRole('img', { name: 'Pedidos por día' })).toBeTruthy()
    expect(days.getByText('dom 15')).toBeTruthy()
    expect(days.getByText('Mejor día: dom 15, 50 pedidos.')).toBeTruthy()
  })

  it.each([
    ['App', 'bg-naranja'],
    ['Barra y mesa', 'bg-ink'],
  ])('marks %s in the legend with a square of its colour', async (label, colour) => {
    await openReport()
    const days = card('Pedidos por día')
    const square = days.getByText(label).querySelector('i[aria-hidden="true"]')
    expect(square?.classList.contains(colour)).toBe(true)
    expect(days.queryByText(/■/)).toBeNull()
  })

  it('splits the orders by channel in percent', async () => {
    await openReport()
    const channels = card('Por canal')
    expect(channels.getByText('58 %')).toBeTruthy()
    expect(channels.getByText('36 %')).toBeTruthy()
    expect(channels.getByText('6 %')).toBeTruthy()
    expect(channels.getByText('WhatsApp')).toBeTruthy()
  })

  it('shows the rush hour and the late orders', async () => {
    await openReport()
    const hours = card('Horas punta')
    expect(
      hours.getByText('21:00–22:00 concentra el 56 % de los pedidos y 11 de los 19 retrasos.'),
    ).toBeTruthy()
    expect(hours.getByText('13')).toBeTruthy()
    expect(hours.queryByText('3')).toBeNull()
  })

  it('lists the most ordered dishes', async () => {
    await openReport()
    const top = card('Lo más pedido')
    expect(top.getByText('Estrella Galicia 1906')).toBeTruthy()
    expect(top.getByText('204')).toBeTruthy()
    expect(top.getByText('Pulpo á feira')).toBeTruthy()
  })

  it('compares the period with the one before', async () => {
    await openReport()
    const table = within(screen.getByRole('table', { name: 'Comparar periodos' }))
    expect(table.getByText('15–21 nov')).toBeTruthy()
    expect(table.getByText('8–14 nov')).toBeTruthy()
    const app = within(table.getByRole('row', { name: /Pedidos por la app/ }))
    expect(app.getByText('+100 %')).toBeTruthy()
    const cancelled = within(table.getByRole('row', { name: /Cancelados/ }))
    expect(cancelled.getByText('+2')).toBeTruthy()
  })

  it('lets the keyboard scroll the comparison', async () => {
    await openReport()
    const box = screen.getByRole('region', { name: 'Comparar periodos' })
    expect(box.tabIndex).toBe(0)
    expect(within(box).getByRole('table')).toBeTruthy()
  })

  it('shows no change in cancelled orders when they are the same', async () => {
    await openReport({
      [`/api/v1/reports/summary?${CURRENT}`]: json({ ...SUMMARY, cancelled: 4 }),
    })
    const table = within(screen.getByRole('table', { name: 'Comparar periodos' }))
    expect(within(table.getByRole('row', { name: /Cancelados/ })).getByText('0')).toBeTruthy()
  })

  it('links to the day close and to the exports', async () => {
    await openReport()
    expect(screen.getByRole('link', { name: 'Cierre del día' }).getAttribute('href')).toBe(
      '/informes/cierre',
    )
    expect(screen.getByRole('link', { name: 'Exportar' }).getAttribute('href')).toBe(
      '/informes/cierre',
    )
    expect(screen.getByRole('link', { name: 'Cierre y exportaciones' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ventas' }).getAttribute('aria-current')).toBe('page')
  })

  it('loads today against yesterday', async () => {
    const { user, fetcher } = await openReport()
    const today = 'from=2026-11-21&to=2026-11-21'
    const yesterday = 'from=2026-11-20&to=2026-11-20'
    stubInformesApi({
      [`/api/v1/reports/summary?${today}`]: json({ ...SUMMARY, orders: 9 }),
      [`/api/v1/reports/summary?${yesterday}`]: json(PREVIOUS_SUMMARY),
      [`/api/v1/reports/orders-by-day?${today}`]: json(DAYS),
      [`/api/v1/reports/orders-by-day?${yesterday}`]: json(DAYS),
      [`/api/v1/reports/peak-hours?${today}`]: json({ hours: [] }),
      [`/api/v1/reports/top-products?${today}`]: json({ products: [] }),
    })
    await user.click(screen.getByRole('button', { name: 'Hoy' }))
    expect(await screen.findByText('Informes · 21 nov vs. 20 nov')).toBeTruthy()
    expect(fetcher).toBeDefined()
  })

  it('loads the month so far', async () => {
    const { user } = await openReport()
    const month = 'from=2026-11-01&to=2026-11-21'
    const before = 'from=2026-10-11&to=2026-10-31'
    stubInformesApi({
      [`/api/v1/reports/summary?${month}`]: json(SUMMARY),
      [`/api/v1/reports/summary?${before}`]: json(PREVIOUS_SUMMARY),
      [`/api/v1/reports/orders-by-day?${month}`]: json(DAYS),
      [`/api/v1/reports/orders-by-day?${before}`]: json(DAYS),
      [`/api/v1/reports/peak-hours?${month}`]: json({ hours: [] }),
      [`/api/v1/reports/top-products?${month}`]: json({ products: [] }),
    })
    await user.click(screen.getByRole('button', { name: 'Mes' }))
    expect(await screen.findByText('Informes · 1–21 nov vs. 11–31 oct')).toBeTruthy()
  })

  it('asks for a valid custom period before loading it', async () => {
    const { user } = await openReport()
    await user.click(screen.getByRole('button', { name: 'Elegir…' }))
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(await screen.findByText('Elige un periodo de entre 1 y 366 días.')).toBeTruthy()
    await user.type(screen.getByLabelText('Desde'), '2026-11-15')
    await user.type(screen.getByLabelText('Hasta'), '2026-11-21')
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(screen.queryByText('Elige un periodo de entre 1 y 366 días.')).toBeNull()
    expect(await screen.findByText('Informes · 15–21 nov vs. 8–14 nov')).toBeTruthy()
  })

  it('says when the period has no orders', async () => {
    await openReport({
      [`/api/v1/reports/summary?${CURRENT}`]: json({ ...SUMMARY, orders: 0, cancelled: 0 }),
      [`/api/v1/reports/orders-by-day?${CURRENT}`]: json({ days: [] }),
      [`/api/v1/reports/peak-hours?${CURRENT}`]: json({ hours: [] }),
      [`/api/v1/reports/top-products?${CURRENT}`]: json({ products: [] }),
    })
    expect(screen.getAllByText('Sin pedidos en este periodo.').length).toBeGreaterThan(0)
  })

  it('shows the failure and retries', async () => {
    let fail = true
    const fetcher = stubInformesApi({
      [`/api/v1/reports/summary?${CURRENT}`]: () =>
        fail ? new Response(null, { status: 500 }) : json(SUMMARY)(),
    })
    const user = openPage(<InformesPage />)
    const retry = await screen.findByRole('button', { name: /reintentar/i })
    fail = false
    await user.click(retry)
    expect(await screen.findByRole('region', { name: 'Pedidos por día' })).toBeTruthy()
    expect(fetcher).toBeDefined()
  })

  it('sends a closed session to sign-in', async () => {
    stubInformesApi({
      [`/api/v1/reports/summary?${CURRENT}`]: () => new Response(null, { status: 401 }),
    })
    openPage(<InformesPage />)
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('tells staff without reports.view they have no access', async () => {
    stubInformesApi()
    openPage(<InformesPage />, ['orders.view'])
    expect(await screen.findByText(/no tienes acceso|sin acceso|permiso/i)).toBeTruthy()
  })
})
