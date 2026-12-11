// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import { EXPORT_URL, READY, stubReportsApi } from '../../../test/reports-api'
import { TallyPage } from './TallyPage'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T20:00:00Z'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const posted = (fetcher: ReturnType<typeof stubReportsApi>) =>
  fetcher.mock.calls
    .filter(([url]) => url === EXPORT_URL)
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown)

const card = () => within(screen.getByRole('region', { name: 'Nueva exportación' }))

describe('Nueva exportación', () => {
  it('generates the orders CSV of this month and offers its download', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await screen.findByRole('heading', { name: 'Nueva exportación' })
    await user.selectOptions(card().getByLabelText('Informe'), 'orders')
    await user.click(card().getByRole('button', { name: 'Generar' }))
    const row = within(await card().findByRole('row', { name: /Pedidos/ }))
    expect(row.getByText('CSV')).toBeTruthy()
    expect(row.getByText('1–9 dic')).toBeTruthy()
    expect(row.getByText('Lista')).toBeTruthy()
    expect(row.getByRole('link', { name: 'Descargar' }).getAttribute('href')).toBe(READY.url)
    expect(posted(fetcher)).toEqual([{ kind: 'orders', from: '2026-12-01', to: '2026-12-09' }])
  })

  it('uses last week and dishes by default choices', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await screen.findByRole('heading', { name: 'Nueva exportación' })
    await user.selectOptions(card().getByLabelText('Periodo'), 'last_week')
    await user.click(card().getByRole('button', { name: 'Generar' }))
    await card().findByRole('row', { name: /Ventas por plato/ })
    expect(posted(fetcher)).toEqual([{ kind: 'products', from: '2026-11-30', to: '2026-12-06' }])
  })

  it('takes a chosen period and refuses one that ends before it starts', async () => {
    const fetcher = stubReportsApi()
    const user = openPage(<TallyPage />)
    await screen.findByRole('heading', { name: 'Nueva exportación' })
    await user.selectOptions(card().getByLabelText('Informe'), 'peak_hours')
    await user.selectOptions(card().getByLabelText('Periodo'), 'custom')
    await user.click(card().getByRole('button', { name: 'Generar' }))
    expect(await card().findByText('Elige un periodo de un día o más.')).toBeTruthy()
    await user.type(card().getByLabelText('Desde'), '2026-12-05')
    await user.type(card().getByLabelText('Hasta'), '2026-12-01')
    await user.click(card().getByRole('button', { name: 'Generar' }))
    expect(await card().findByText('Elige un periodo de un día o más.')).toBeTruthy()
    expect(posted(fetcher)).toEqual([])
    await user.clear(card().getByLabelText('Hasta'))
    await user.type(card().getByLabelText('Hasta'), '2026-12-08')
    await user.click(card().getByRole('button', { name: 'Generar' }))
    await card().findByRole('row', { name: /Horas punta/ })
    expect(posted(fetcher)).toEqual([{ kind: 'peak_hours', from: '2026-12-05', to: '2026-12-08' }])
  })

  it('shows a failed export with a retry that asks again', async () => {
    let answer = () => new Response(null, { status: 503 })
    stubReportsApi({ [EXPORT_URL]: () => answer() })
    const user = openPage(<TallyPage />)
    await screen.findByRole('heading', { name: 'Nueva exportación' })
    await user.click(card().getByRole('button', { name: 'Generar' }))
    const failed = within(await card().findByRole('row', { name: /Error/ }))
    answer = () => Response.json(READY, { status: 201 })
    await user.click(failed.getByRole('button', { name: 'Reintentar' }))
    expect(await card().findByRole('link', { name: 'Descargar' })).toBeTruthy()
  })
})
