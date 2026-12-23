// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { json } from '../../../test/bar-api'
import { openPage } from '../../../test/content-page-harness'
import { refusal } from '../../../test/procurement-api'
import { sentBody, stubStockApi } from '../../../test/stock-api'
import { ASSISTANT_ROUTE, PROTECTED_ROUTES, REPORTS_FORECAST_ROUTE } from '../../auth/routes'
import { visibleNav } from '../nav'
import { ForecastPage } from './ForecastPage'
import { weekNumber } from './week-number'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const FLAGS = 'GET /api/v1/feature-flags'
const FORECAST = 'GET /api/v1/forecast'
const RECALCULATE = 'POST /api/v1/forecast/recalculate'
const FEEDS = 'GET /api/v1/fixture-feeds'

const day = (date: string, qty: number) => ({ day: date, qty, weather: null, matches: [] })
const WEEK = [
  day('2026-12-21', 20),
  day('2026-12-22', 25),
  day('2026-12-23', 30),
  {
    day: '2026-12-24',
    qty: 80,
    weather: { rain_probability: 70, temp_min_c: 6, temp_max_c: 12 },
    matches: ['Celta - Deportivo'],
  },
  day('2026-12-25', 0),
  day('2026-12-26', 40),
  day('2026-12-27', 35),
]
const PULPO = {
  variant_id: 'v1',
  name: 'Pulpo á feira',
  qty: 38,
  high_qty: 45,
  stock_qty: 30,
  missing: { name: 'Pulpo', unit: 'g', quantity_milli: 2_000_000 },
}
const TOMORROW = {
  generated_at: '2026-12-22T23:30:00.000Z',
  week: WEEK,
  day: '2026-12-24',
  items: [
    PULPO,
    { ...PULPO, variant_id: 'v2', name: 'Tarta', stock_qty: 90, missing: null },
    { ...PULPO, variant_id: 'v3', name: 'Caña', stock_qty: null, missing: null },
  ],
}
const CELTA = { teams: ['Celta'], competition: null, draft_events: true }

function open(overrides = {}, permissions = ['reports.view', 'content.manage']) {
  const fetcher = stubStockApi({
    [FLAGS]: json({ items: [] }),
    [FORECAST]: json(TOMORROW),
    [RECALCULATE]: json({ ...TOMORROW, items: [] }),
    [FEEDS]: json(CELTA),
    'PUT /api/v1/fixture-feeds': json(CELTA),
    ...overrides,
  })
  return { fetcher, user: openPage(<ForecastPage />, permissions) }
}

const rowOf = async (name: string) =>
  within((await screen.findByText(name, { selector: 'td' })).closest('tr') as HTMLElement)

describe('Inteligencia in the sidebar', () => {
  it('leads to the forecast and the assistant, behind the sign-in', () => {
    const item = visibleNav(['reports.view']).find(({ key }) => key === 'intel')
    expect(item?.href).toBe(REPORTS_FORECAST_ROUTE)
    expect(item?.pages).toContain(ASSISTANT_ROUTE)
    expect(PROTECTED_ROUTES).toContain(ASSISTANT_ROUTE)
  })

  it('leads who only writes the menu to the assistant', () => {
    const item = visibleNav(['catalog.manage']).find(({ key }) => key === 'intel')
    expect(item?.href).toBe(ASSISTANT_ROUTE)
  })
})

describe('the ISO week', () => {
  it.each([
    ['2026-12-21', 52],
    ['2026-12-31', 53],
    ['2027-01-01', 53],
    ['2027-01-04', 1],
    ['2024-12-30', 1],
  ])('of %s is %i', (date, week) => {
    expect(weekNumber(date)).toBe(week)
  })
})

describe('ForecastPage', () => {
  it('draws the week with its peak and its matches', async () => {
    open()
    const chart = within(
      await screen.findByRole('region', { name: 'Raciones previstas · semana 52' }),
    )
    const days = chart.getAllByRole('listitem').map((row) => row.textContent)
    expect(days).toEqual(['20lun', '25mar', '30mié', '80juepartido', '0vie', '40sáb', '35dom'])
    const bars = chart.getAllByRole('listitem').map((row) => row.querySelector('.bg-naranja'))
    expect(bars.map(Boolean)).toEqual([false, false, false, true, false, false, false])
    expect(screen.getByText('Inteligencia · actualizado mié 23 dic 00:30')).toBeTruthy()
  })

  it('draws flat bars when nothing is expected', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, week: [day('2026-12-24', 0)] }) })
    const chart = await screen.findByRole('region', { name: /semana 52/ })
    expect(chart.querySelector('.bg-naranja')).toBeNull()
  })

  it('says what to prepare, the busy day, what the stock is enough for and what is missing', async () => {
    open()
    const cells = async (name: string) =>
      (await rowOf(name)).getAllByRole('cell').map((cell) => cell.textContent)
    expect(await cells('Pulpo á feira')).toEqual([
      'Pulpo á feira',
      '38 rac.',
      '45 rac.',
      '30 rac.',
      'Faltan 2 kg de Pulpo',
    ])
    expect(await cells('Tarta')).toEqual(['Tarta', '38 rac.', '45 rac.', '90 rac.', '—'])
    expect((await cells('Caña')).slice(3)).toEqual(['—', '—'])
    expect(
      screen.getByRole('region', { name: 'Lista de preparación · mañana jue 24 dic' }),
    ).toBeTruthy()
    expect(screen.getByText('Lluvia 70 % · de 6 a 12 °C')).toBeTruthy()
    expect(screen.getByText('Partido: Celta - Deportivo')).toBeTruthy()
  })

  it('says when there is no weather, no match and no sales', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, week: WEEK.slice(0, 3), items: [] }) })
    expect(await screen.findByText('Sin datos del tiempo')).toBeTruthy()
    expect(screen.getByText(/Mañana no juega ningún equipo/)).toBeTruthy()
    expect(screen.getByText(/No hay ventas de ese día/)).toBeTruthy()
  })

  it('says when tomorrow has no forecast yet', async () => {
    open({ [FORECAST]: json({ ...TOMORROW, generated_at: null, week: [], items: [] }) })
    expect(await screen.findByText(/Aún no hay previsión para mañana/)).toBeTruthy()
    expect(screen.queryByText(/Lista de preparación/)).toBeNull()
  })

  it('works the forecast out again', async () => {
    let finish: (answer: Response) => void = () => {}
    const { user } = open({
      [RECALCULATE]: () => new Promise<Response>((resolve) => (finish = resolve)),
    })
    await user.click(await screen.findByRole('button', { name: 'Recalcular' }))
    expect(await screen.findByText('Recalculando previsión')).toBeTruthy()
    finish(json({ ...TOMORROW, items: [] })())
    expect(await screen.findByText('Previsión recalculada.')).toBeTruthy()
    expect(screen.queryByText('Recalculando previsión')).toBeNull()
    expect(screen.getByText(/No hay ventas de ese día/)).toBeTruthy()
  })

  it('keeps the old forecast when it cannot be worked out again', async () => {
    const { user } = open({ [RECALCULATE]: json({}, 500) })
    await user.click(await screen.findByRole('button', { name: 'Recalcular' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Pulpo á feira')).toBeTruthy()
  })

  it('sends a signed-out visitor to the login page', async () => {
    open({ [FORECAST]: refusal('unauthorized', 401) })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it.each([
    ['nothing', {}],
    ['a wrong day', { ...TOMORROW, week: [{}] }],
    ['a wrong dish', { ...TOMORROW, items: [{}] }],
  ])('offers to try again on %s', async (_case, body) => {
    open({ [FORECAST]: json(body) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})

describe('the teams dialog', () => {
  const openTeams = async (overrides = {}) => {
    const opened = open(overrides)
    await opened.user.click(await screen.findByRole('button', { name: 'Equipos que seguir' }))
    return opened
  }
  const form = () => screen.findByRole('form', { name: 'Calendario de fútbol' })

  it('is only for who manages the agenda', async () => {
    open({}, ['reports.view'])
    await screen.findByText('Pulpo á feira')
    expect(screen.queryByRole('button', { name: 'Equipos que seguir' })).toBeNull()
  })

  it('saves the competition, the teams and the agenda switch', async () => {
    const { fetcher, user } = await openTeams()
    await form()
    await user.selectOptions(screen.getByLabelText('Competición'), 'LaLiga Hypermotion')
    const box = screen.getByLabelText('Añadir equipo')
    await user.type(box, ' Lugo {Enter}')
    await user.type(box, 'Lugo')
    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    await user.click(screen.getByRole('button', { name: 'Quitar Celta' }))
    expect(screen.getByText('Activado')).toBeTruthy()
    await user.click(screen.getByRole('switch'))
    expect(screen.getByText('Desactivado')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Equipos guardados')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sentBody(fetcher, 'PUT', '/api/v1/fixture-feeds')).toEqual({
      teams: ['Lugo'],
      competition: 'LaLiga Hypermotion',
      draft_events: false,
    })
    await user.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByText('Equipos guardados')).toBeNull()
  })

  it('can go back to every competition', async () => {
    const { fetcher, user } = await openTeams({
      [FEEDS]: json({ ...CELTA, competition: 'LaLiga EA Sports' }),
    })
    await form()
    await user.selectOptions(screen.getByLabelText('Competición'), 'Todas las competiciones')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText('Equipos guardados')
    expect(sentBody(fetcher, 'PUT', '/api/v1/fixture-feeds').competition).toBeNull()
  })

  it('refuses a name that is too short and more than 20 teams', async () => {
    const teams = Array.from({ length: 20 }, (_, index) => `Equipo ${index}`)
    const { user } = await openTeams({ [FEEDS]: json({ ...CELTA, teams }) })
    await form()
    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    expect(await screen.findByText('Escribe el nombre del equipo.')).toBeTruthy()
    await user.type(screen.getByLabelText('Añadir equipo'), 'Lugo{Enter}')
    expect(await screen.findByText('Puedes seguir 20 equipos como máximo.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers to load the teams again', async () => {
    await openTeams({ [FEEDS]: json({ teams: [1] }) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
})
