// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { refusal } from '../../../test/procurement-api'
import { sentBody, stubStockApi } from '../../../test/stock-api'
import { madridBusinessDate, shiftDate } from './business-date'
import { ForecastPage } from './ForecastPage'
import { MarginsPage } from './MarginsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const today = madridBusinessDate(new Date())
const MARGINS = `GET /api/v1/reports/margins?from=${shiftDate(today, -29)}&to=${today}`
const FORECAST = 'GET /api/v1/reports/forecast'
const FLAGS = 'GET /api/v1/feature-flags'

const PULPO_DISH = {
  variant_id: 'v1',
  name: 'Pulpo á feira',
  price_cents: 1_100,
  net_price_cents: 1_000,
  cost_cents: 1_250,
  margin_cents: -250,
  margin_bp: -2_500,
  qty: 3,
  total_margin_cents: -750,
}
const TARTA = {
  ...PULPO_DISH,
  variant_id: 'v2',
  name: 'Tarta',
  cost_cents: 200,
  margin_cents: 800,
  margin_bp: 8_000,
  total_margin_cents: 2_400,
}
const NO_COST = {
  ...PULPO_DISH,
  variant_id: 'v3',
  name: 'Caña',
  cost_cents: null,
  margin_cents: null,
  margin_bp: null,
  total_margin_cents: null,
}

const TOMORROW = {
  day: '2026-12-24',
  generated_at: '2026-12-23T03:15:00.000Z',
  weather: { rain_probability: 70, temp_min_c: 6, temp_max_c: 12 },
  matches: ['Celta - Deportivo'],
  items: [{ variant_id: 'v1', name: 'Pulpo á feira', qty: 14 }],
}

describe('MarginsPage', () => {
  const open = (overrides = {}) => {
    stubStockApi({
      [FLAGS]: json({ items: [] }),
      [MARGINS]: json({ items: [PULPO_DISH, TARTA, NO_COST] }),
      ...overrides,
    })
    return openPage(<MarginsPage />, ['reports.view'])
  }

  const row = async (name: string) =>
    within((await screen.findByText(name, { selector: 'td' })).closest('tr') as HTMLElement)

  it('shows the price, cost, margin and state of each dish', async () => {
    open()
    const loss = await row('Pulpo á feira')
    expect(loss.getByText(/^11,00/)).toBeTruthy()
    expect(loss.getByText('-25 %')).toBeTruthy()
    expect(loss.getByText('Bajo 55 %')).toBeTruthy()
    const good = await row('Tarta')
    expect(good.getByText('80 %')).toBeTruthy()
    expect(good.getByText('Bien')).toBeTruthy()
    const none = await row('Caña')
    expect(none.getByText('Sin coste')).toBeTruthy()
    expect(none.getAllByText('—')).toHaveLength(2)
  })

  it.each([
    [5_499, 'Bajo 55 %'],
    [5_500, 'Bien'],
  ])('marks a margin of %i basis points as %s', async (rate, state) => {
    open({ [MARGINS]: json({ items: [{ ...TARTA, margin_bp: rate }] }) })
    expect((await row('Tarta')).getByText(state)).toBeTruthy()
  })

  it('sums up the margin weighted by sales and names the dishes under the target', async () => {
    open({
      [MARGINS]: json({
        items: [PULPO_DISH, { ...TARTA, qty: 9, total_margin_cents: 7_200 }, NO_COST],
      }),
    })
    const average = within(await screen.findByRole('region', { name: 'Margen medio' }))
    expect(average.getByText('53,8 %')).toBeTruthy()
    const low = within(screen.getByRole('region', { name: 'Platos bajo objetivo' }))
    expect(low.getByText('1')).toBeTruthy()
    expect(low.getByText('Pulpo á feira')).toBeTruthy()
  })

  it('counts the other dishes under the target after the worst one', async () => {
    const worse = { ...PULPO_DISH, variant_id: 'v4', name: 'Raxo' }
    open({ [MARGINS]: json({ items: [PULPO_DISH, worse] }) })
    const low = within(await screen.findByRole('region', { name: 'Platos bajo objetivo' }))
    expect(low.getByText('Pulpo á feira y 1 más')).toBeTruthy()
  })

  it('has no average without sales, and says when every dish reaches the target', async () => {
    open({ [MARGINS]: json({ items: [{ ...TARTA, qty: 0, total_margin_cents: 0 }] }) })
    const average = within(await screen.findByRole('region', { name: 'Margen medio' }))
    expect(average.getByText('—')).toBeTruthy()
    const low = within(screen.getByRole('region', { name: 'Platos bajo objetivo' }))
    expect(low.getByText('Todos llegan al 55 %')).toBeTruthy()
  })

  it('says when there is nothing worked out yet', async () => {
    open({ [MARGINS]: json({ items: [] }) })
    expect(await screen.findByText(/Aún no hay costes calculados/)).toBeTruthy()
  })

  it('offers to try again on an answer it does not know', async () => {
    open({ [MARGINS]: json({ items: [{ name: 'x' }] }) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('hides the tabs of the features that are off', async () => {
    const items = ['procurement.margins', 'intel.forecast'].map((key) => ({ key, enabled: false }))
    open({ [FLAGS]: json({ items }) })
    await screen.findByText('Tarta')
    await vi.waitFor(() => expect(screen.queryByRole('link', { name: 'Previsión' })).toBeNull())
    expect(screen.queryByRole('link', { name: 'Márgenes' })).toBeNull()
  })
})

describe('ForecastPage', () => {
  const open = (overrides = {}) => {
    const fetcher = stubStockApi({
      [FLAGS]: json({ items: [] }),
      [FORECAST]: json(TOMORROW),
      'GET /api/v1/fixture-feeds': json({ teams: ['Celta'] }),
      'PUT /api/v1/fixture-feeds': json({ teams: ['Celta', 'Lugo'] }),
      ...overrides,
    })
    return { fetcher, user: openPage(<ForecastPage />, ['reports.view', 'content.manage']) }
  }

  it('shows the prep list with the weather and the matches', async () => {
    open()
    const dish = within((await screen.findByText('Pulpo á feira')).closest('tr') as HTMLElement)
    expect(dish.getByText('14 rac.')).toBeTruthy()
    expect(
      screen.getByRole('region', { name: 'Lista de preparación · mañana jue 24 dic' }),
    ).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Factores' })).toBeTruthy()
    expect(screen.getByText('Lluvia 70 % · de 6 a 12 °C')).toBeTruthy()
    expect(screen.getByText('Partido: Celta - Deportivo')).toBeTruthy()
  })

  it('says when the forecast has no weather and no sales', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, weather: null, matches: [], items: [] }) })
    expect(await screen.findByText(/Sin datos del tiempo/)).toBeTruthy()
    expect(screen.getByText('Ningún partido de los equipos que sigue el bar.')).toBeTruthy()
    expect(screen.getByText(/No hay ventas de ese día/)).toBeTruthy()
  })

  it('says when tomorrow has no forecast yet', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, generated_at: null }) })
    expect(await screen.findByText(/Aún no hay previsión para mañana/)).toBeTruthy()
  })

  it('sends a signed-out visitor to the login page', async () => {
    open({ [FORECAST]: refusal('unauthorized', 401) })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('offers to try again on answers it does not know', async () => {
    open({ [FORECAST]: json({}), 'GET /api/v1/fixture-feeds': json({ teams: [1] }) })
    expect(await screen.findAllByRole('button', { name: 'Reintentar' })).toHaveLength(2)
  })

  it('saves one team per line without the empty ones', async () => {
    const { fetcher, user } = open()
    const box = (await screen.findByLabelText('Un equipo por línea')) as HTMLTextAreaElement
    await user.type(box, '\n Lugo \n')
    await user.click(screen.getByRole('button', { name: 'Guardar equipos' }))
    expect(await screen.findByText('Equipos guardados.')).toBeTruthy()
    expect(sentBody(fetcher, 'PUT', '/api/v1/fixture-feeds')).toEqual({ teams: ['Celta', 'Lugo'] })
    expect(box.value).toBe('Celta\nLugo')
  })

  it('says who may not choose the teams', async () => {
    open({ 'GET /api/v1/fixture-feeds': refusal('forbidden', 403) })
    expect(await screen.findByText('No tienes permiso para elegir los equipos.')).toBeTruthy()
  })
})
