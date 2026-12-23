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

  it('shows the cost and margin of each dish, and "Sin coste" for one without a recipe', async () => {
    open()
    const loss = within((await screen.findByText('Pulpo á feira')).closest('tr') as HTMLElement)
    expect(loss.getByText(/-25 %/)).toBeTruthy()
    const good = within(screen.getByText('Tarta').closest('tr') as HTMLElement)
    expect(good.getByText(/80 %/)).toBeTruthy()
    const none = within(screen.getByText('Caña').closest('tr') as HTMLElement)
    expect(none.getByText('Sin coste')).toBeTruthy()
    expect(none.getAllByText('—')).toHaveLength(2)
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
    expect(dish.getByText('14')).toBeTruthy()
    expect(screen.getByText('Lluvia 70 % · de 6 a 12 °C')).toBeTruthy()
    expect(screen.getByText('Partido: Celta - Deportivo')).toBeTruthy()
  })

  it('says when the forecast has no weather and no sales', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, weather: null, matches: [], items: [] }) })
    expect(await screen.findByText(/Sin datos del tiempo/)).toBeTruthy()
    expect(screen.getByText(/No hay ventas de ese día/)).toBeTruthy()
  })

  it('says when tomorrow has no forecast yet', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, generated_at: null }) })
    expect(await screen.findByText(/Aún no hay previsión para mañana/)).toBeTruthy()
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
