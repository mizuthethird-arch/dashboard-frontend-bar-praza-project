// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { whenText } from '../bar/audit-format'
import { closeDay, loadJobs } from './jobs-api'
import { JobsCard } from './JobsCard'

const LIST = 'GET /api/v1/jobs'
const CLOSE = 'POST /api/v1/jobs/close-business-day'
const BUTTON = 'Ejecutar cierre del día ahora'
const CLOSED = 'Cierre del 24/12/2026 hecho.'
const RUN_AT = '2026-12-24T04:15:09.000Z'
const DAY = { name: 'close-business-day', runs_at: '06:00', status: null, last_run_at: null }
const FORECAST = { name: 'forecast', runs_at: '04:15', status: 'done', last_run_at: RUN_AT }
const RUN = { name: 'close-business-day', run_key: '2026-12-24', status: 'done' }

const card = () => within(screen.getByRole('region', { name: 'Tareas programadas' }))
const button = () => screen.findByRole<HTMLButtonElement>('button', { name: BUTTON })
/** The words of each row of the table, without its headings. */
const rows = () =>
  card()
    .getAllByRole('row')
    .slice(1)
    .map((row) => Array.from(row.children, (cell) => cell.textContent))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(routes = {}) {
  const api = stubPanelApi({ [LIST]: ok({ items: [DAY, FORECAST] }), [CLOSE]: ok(RUN), ...routes })
  return { ...api, user: openPage(<JobsCard />) }
}

/** Keeps the close waiting until it is released. */
function holdClose() {
  const answer = fetch
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') await released
    return answer(url, init)
  })
  return release
}

describe('the list of tasks', () => {
  it('shows the name, the time, the last run and the state of each one', async () => {
    open()
    await button()
    expect(
      card()
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent),
    ).toEqual(['Tarea', 'Cuándo', 'Última', 'Estado'])
    expect(rows()).toEqual([
      ['Cierre del día', expect.stringContaining('06:00'), '—', 'Sin ejecutar'],
      [
        'Previsión de demanda',
        expect.stringContaining('04:15'),
        expect.stringContaining(whenText(RUN_AT)),
        'Correcta',
      ],
    ])
  })

  it.each([
    ['done', RUN_AT, 'Correcta'],
    ['failed', RUN_AT, 'Falló'],
    ['running', RUN_AT, 'En marcha'],
    [null, null, 'Sin ejecutar'],
  ])('says how a run that is %s went', async (status, last_run_at, words) => {
    open({ [LIST]: ok({ items: [{ ...FORECAST, status, last_run_at }] }) })
    expect(await screen.findByText(words)).toBeTruthy()
    expect(rows()).toHaveLength(1)
  })

  it.each([
    ['close-business-day', 'Cierre del día'],
    ['forecast', 'Previsión de demanda'],
    ['weather-sync', 'Tiempo y partidos'],
    ['cost-refresh', 'Coste de los platos'],
    ['cleanup-unconfirmed-photos', 'Limpieza de fotos'],
    ['new-job', 'new-job'],
    ['constructor', 'constructor'],
  ])('names %s as %s', async (name, title) => {
    open({ [LIST]: ok({ items: [{ ...FORECAST, name }] }) })
    expect(await screen.findByText(title)).toBeTruthy()
  })

  it('says when there is none', async () => {
    open({ [LIST]: ok({ items: [] }) })
    expect(await screen.findByText('No hay tareas programadas.')).toBeTruthy()
    expect(screen.queryByRole('row')).toBeNull()
  })

  it('shows that it is loading', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    openPage(<JobsCard />)
    const region = screen.getByRole('region', { name: 'Tareas programadas' })
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(screen.queryByRole('row')).toBeNull()
  })

  it('says when it is not allowed, with no retry', async () => {
    open({ [LIST]: refused(403, 'forbidden') })
    expect(await screen.findByText('No tienes permiso para ver las tareas.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('goes to sign-in when the session is over', async () => {
    open({ [LIST]: refused(401, 'unauthorized') })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })

  it('loads again after a failure', async () => {
    const { user, routes } = open({ [LIST]: refused(500, 'internal') })
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    routes[LIST] = ok({ items: [FORECAST] })
    await user.click(retry)
    expect(await screen.findByText('Previsión de demanda')).toBeTruthy()
  })

  it.each([
    ['there is no list', {}],
    ['a task has no name', { items: [{ ...FORECAST, name: undefined }] }],
    ['a task has no time', { items: [{ ...FORECAST, runs_at: undefined }] }],
    ['a state is unknown', { items: [{ ...FORECAST, status: 'paused' }] }],
    ['a task has no state', { items: [{ ...FORECAST, status: undefined }] }],
    ['the last run is a number', { items: [{ ...FORECAST, last_run_at: 5 }] }],
    ['a task has no last run', { items: [{ ...FORECAST, last_run_at: undefined }] }],
  ])('offers to load again when %s', async (_name, body) => {
    open({ [LIST]: ok(body) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    await expect(loadJobs()).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('the close of the day by hand', () => {
  it('says which day is closed and loads the list again', async () => {
    const { user, sent, routes } = open()
    const close = await button()
    routes[LIST] = ok({ items: [{ ...DAY, status: 'done', last_run_at: RUN_AT }, FORECAST] })
    await user.click(close)
    expect((await screen.findByText(CLOSED)).closest('[role="status"]')).toBeTruthy()
    await vi.waitFor(() => expect(screen.getAllByText('Correcta')).toHaveLength(2))
    expect(screen.getByText(CLOSED)).toBeTruthy()
    expect(sent(CLOSE)).toEqual([undefined])
    expect(sent(LIST)).toHaveLength(2)
  })

  it('cannot be asked twice while it runs', async () => {
    const { user, sent } = open()
    const close = await button()
    expect(close.disabled).toBe(false)
    const release = holdClose()
    await user.click(close)
    expect((await button()).disabled).toBe(true)
    await user.click(await button())
    release()
    await screen.findByText(CLOSED)
    expect((await button()).disabled).toBe(false)
    expect(sent(CLOSE)).toHaveLength(1)
  })

  it.each([
    ['it is already running', refused(409, 'job_running'), 'El cierre ya está en marcha.'],
    ['it is not allowed', refused(403, 'csrf'), 'No tienes permiso para esta acción.'],
    ['the server fails', refused(500, 'internal'), 'El servidor no ha podido responder.'],
  ])('says why when %s', async (_name, answer, words) => {
    const { user } = open({ [CLOSE]: answer })
    await user.click(await button())
    expect((await screen.findByRole('alert')).textContent).toBe(words)
    expect((await button()).disabled).toBe(false)
    expect(screen.queryByText(/hecho\.$/)).toBeNull()
  })

  it('says when there is no connection', async () => {
    const offline = () => {
      throw new TypeError('Failed to fetch')
    }
    const { user } = open({ [CLOSE]: offline })
    await user.click(await button())
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No pudimos conectar con el servidor.',
    )
  })

  it.each([
    ['nothing', undefined],
    ['no date', { ...RUN, run_key: undefined }],
    ['a date that is a number', { ...RUN, run_key: 20261224 }],
  ])('does not say that the day is closed when the answer has %s', async (_name, body) => {
    const { user } = open({ [CLOSE]: ok(body) })
    await user.click(await button())
    expect((await screen.findByRole('alert')).textContent).toBe(
      'La respuesta del servidor no es válida.',
    )
    expect(screen.queryByText(/hecho\.$/)).toBeNull()
    await expect(closeDay()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('goes to sign-in when the session ends', async () => {
    const { user } = open({ [CLOSE]: refused(401, 'unauthorized') })
    await user.click(await button())
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
