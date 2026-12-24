// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openPage } from '../../../test/content-page-harness'
import { ok, refused, stubPanelApi } from '../../../test/panel-api'
import { CONFIRMED, DAY, MATCH, RESERVATION, WEEK, weekFrom } from '../../../test/reservations-api'
import { mondayOf } from '../rota/week'
import { loadWeek } from './reservations-api'
import { ReservationsPage } from './ReservationsPage'

const LIST = 'GET /api/v1/reservations'
const WEEK_LIST = 'GET /api/v1/reservations/week'
const CREATE = 'POST /api/v1/reservations/manual'
const EVENTS = 'GET /api/v1/events'
const PATCH_1 = 'PATCH /api/v1/reservations/r1'
const PATCH_2 = 'PATCH /api/v1/reservations/r2'
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const dialog = () => within(screen.getByRole('dialog'))
const row = (name: RegExp) => screen.findByRole('row', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:00:00.000Z') })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function open(routes = {}) {
  const api = stubPanelApi({ [LIST]: ok(DAY), [EVENTS]: ok({ items: [MATCH] }), ...routes })
  const mondays = () => api.queries(WEEK_LIST).map((query) => mondayOf(query.replace('date=', '')))
  return { ...api, mondays, user: openPage(<ReservationsPage />) }
}

describe('the reservations of a day', () => {
  it('shows the day with its totals, and marks the day of a match', async () => {
    const { queries } = open()
    expect(
      await row(/20:30 Peña Celeste 8 Terraza · T1\+T2 Partido Web Pendiente Confirmar/),
    ).toBeTruthy()
    expect(await row(/20:30 Carmen V. 1 — — Teléfono Confirmada Sentar/)).toBeTruthy()
    expect(screen.getByText('Reservas · jue 24 dic · 9 personas')).toBeTruthy()
    expect(screen.getByText('1 pendiente')).toBeTruthy()
    expect(screen.getByText('capacidad 60')).toBeTruthy()
    expect(screen.getByText('4 %')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'sáb 26 dic · partido' })).toBeTruthy()
    expect(queries(LIST)).toEqual(['date=2026-12-24'])
  })

  it('changes the day with the buttons or the calendar', async () => {
    const { user, queries, routes } = open()
    await row(/Carmen/)
    routes[LIST] = ok({ ...DAY, count: 0, pending: 0, items: [] })
    await user.click(button('vie 25 dic'))
    expect(await screen.findByText('Sin reservas este día')).toBeTruthy()
    expect(screen.getByText('0 pendientes')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Otro día'), { target: { value: '2027-01-10' } })
    fireEvent.change(screen.getByLabelText('Otro día'), { target: { value: '' } })
    await screen.findByText('Sin reservas este día')
    expect(queries(LIST).slice(-2)).toEqual(['date=2026-12-25', 'date=2027-01-10'])
  })

  it('confirms and seats from the list', async () => {
    const { user, sent, queries } = open({ [PATCH_1]: ok({}), [PATCH_2]: ok({}) })
    await row(/Carmen/)
    await user.click(button('Confirmar a Peña Celeste'))
    await vi.waitFor(() => expect(queries(LIST)).toHaveLength(2))
    await user.click(button('Sentar a Carmen V.'))
    await vi.waitFor(() => expect(queries(LIST)).toHaveLength(3))
    expect(sent(PATCH_1)).toEqual([{ status: 'confirmed' }])
    expect(sent(PATCH_2)).toEqual([{ status: 'seated' }])
  })

  it('says when someone else changed it first', async () => {
    const { user } = open({ [PATCH_1]: refused(409, 'invalid_transition') })
    await row(/Carmen/)
    await user.click(button('Confirmar a Peña Celeste'))
    expect(await screen.findByText('Otra persona ya cambió esta reserva.')).toBeTruthy()
  })

  it('marks a no-show from the actions', async () => {
    const { user, sent } = open({ [PATCH_2]: ok({}) })
    await row(/Carmen/)
    await user.click(button('Carmen V.'))
    expect(dialog().getByRole('heading', { name: /Carmen V. · 1 persona · 20:30/ })).toBeTruthy()
    await user.click(button('Marcar «no vino»'))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent(PATCH_2)).toEqual([{ status: 'no_show' }])
  })

  it('changes the table alone, or the time too', async () => {
    const { user, sent } = open({ [PATCH_1]: ok({}) })
    await row(/Carmen/)
    await user.click(button('Peña Celeste'))
    await user.click(button('Cambiar mesa u hora'))
    await user.clear(dialog().getByLabelText('Mesa'))
    await user.click(button('Guardar cambio'))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(button('Peña Celeste'))
    await user.click(button('Cambiar mesa u hora'))
    const when = dialog().getByLabelText('Día y hora')
    fireEvent.change(when, { target: { value: '' } })
    await user.click(button('Guardar cambio'))
    expect(dialog().getByRole('alert').textContent).toBe('Elige el día y la hora.')
    fireEvent.change(when, { target: { value: '2026-12-24T22:00' } })
    await user.click(button('Guardar cambio'))
    await vi.waitFor(() => expect(sent(PATCH_1)).toHaveLength(2))
    expect(sent(PATCH_1)).toEqual([
      { table_label: null },
      { table_label: 'T1+T2', starts_at: '2026-12-24T21:00:00.000Z' },
    ])
  })

  it('offers no step for one that is over', async () => {
    const over = { ...CONFIRMED, status: 'no_show', zone: 'inside' }
    const { user } = open({ [LIST]: ok({ ...DAY, items: [over] }) })
    await row(/Carmen V. 1 Comedor — Teléfono No vino/)
    await user.click(button('Carmen V.'))
    expect(screen.queryByRole('button', { name: 'Cambiar mesa u hora' })).toBeNull()
    await user.click(dialog().getAllByRole('button', { name: 'Cerrar' })[1])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    ['a total is missing', { ...DAY, people: undefined }],
    ['a reservation is broken', { ...DAY, items: [{ ...RESERVATION, party_size: '8' }] }],
  ])('offers to load again when %s', async (_name, body) => {
    open({ [LIST]: ok(body), [EVENTS]: ok({ items: [{}] }) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('is closed to who may not manage reservations', async () => {
    const { sent } = stubPanelApi({})
    openPage(<ReservationsPage />, ['orders.view'])
    expect(await screen.findByText(/acceso|permiso/i)).toBeTruthy()
    expect(sent(CREATE)).toEqual([])
  })
})

describe('the reservations of a week', () => {
  const pressed = (name: string) => button(name).getAttribute('aria-pressed')
  const daySection = (name: string) => screen.findByRole('region', { name })

  async function openWeek(routes = {}) {
    const api = open({ [WEEK_LIST]: ok(WEEK), ...routes })
    await row(/Carmen/)
    await api.user.click(button('Semana'))
    return api
  }

  it('starts with the list of the day', async () => {
    const { queries } = open()
    await row(/Carmen/)
    expect(screen.getByRole('group', { name: 'Vista' })).toBeTruthy()
    expect(pressed('Lista')).toBe('true')
    expect(pressed('Semana')).toBe('false')
    expect(queries(WEEK_LIST)).toEqual([])
  })

  it('shows the seven days with their totals and reservations', async () => {
    const { queries } = await openWeek()
    const thursday = await daySection('jue 24 dic')
    expect(pressed('Lista')).toBe('false')
    expect(pressed('Semana')).toBe('true')
    expect(queries(WEEK_LIST)).toEqual(['date=2026-12-24'])
    expect(screen.getByText('lun 21 dic a dom 27 dic')).toBeTruthy()
    expect(within(thursday).getByText('3 reservas · 13 personas')).toBeTruthy()
    expect(thursday.textContent).toMatch(
      /13:00.*Iago.*4.*Sentados.*13:30.*Uxía.*3.*Cancelada.*14:00.*Brais.*2.*No vino.*20:30.*Peña Celeste.*8.*Pendiente.*21:00.*Carmen V\..*1.*Confirmada/,
    )
    expect(within(await daySection('vie 25 dic')).getByText('1 reserva · 1 persona')).toBeTruthy()
    for (const day of ['lun 21 dic', 'mar 22 dic', 'mié 23 dic', 'sáb 26 dic', 'dom 27 dic']) {
      expect(within(await daySection(day)).getByText('0 reservas · 0 personas')).toBeTruthy()
    }
    expect(screen.queryByText('Sin reservas esta semana')).toBeNull()
  })

  it('goes to the weeks before and after', async () => {
    const { user, routes, mondays } = await openWeek()
    await daySection('jue 24 dic')
    routes[WEEK_LIST] = ok(weekFrom('2026-12-28'))
    await user.click(button('Semana siguiente'))
    expect(await screen.findByText('Sin reservas esta semana')).toBeTruthy()
    expect(screen.getByText('lun 28 dic a dom 3 ene')).toBeTruthy()
    routes[WEEK_LIST] = ok(WEEK)
    await user.click(button('Semana anterior'))
    expect(await daySection('jue 24 dic')).toBeTruthy()
    routes[WEEK_LIST] = ok(weekFrom('2026-12-14'))
    await user.click(button('Semana anterior'))
    expect(await screen.findByText('Sin reservas esta semana')).toBeTruthy()
    expect(screen.getByText('lun 14 dic a dom 20 dic')).toBeTruthy()
    expect(mondays()).toEqual(['2026-12-21', '2026-12-28', '2026-12-21', '2026-12-14'])
  })

  it('opens the list on a day of the week', async () => {
    const { user, queries } = await openWeek()
    await daySection('vie 25 dic')
    await user.click(button('Ver vie 25 dic'))
    expect(await row(/Carmen/)).toBeTruthy()
    expect(pressed('Lista')).toBe('true')
    expect(pressed('vie 25 dic')).toBe('true')
    expect(queries(LIST).at(-1)).toBe('date=2026-12-25')
    expect(screen.queryByRole('button', { name: 'Semana siguiente' })).toBeNull()
  })

  it('opens the week of the day chosen, and goes back to the list', async () => {
    const { user, mondays } = open({
      [WEEK_LIST]: ok(weekFrom('2027-01-04')),
    })
    await row(/Carmen/)
    fireEvent.change(screen.getByLabelText('Otro día'), { target: { value: '2027-01-10' } })
    await user.click(button('Semana'))
    expect(await screen.findByText('lun 4 ene a dom 10 ene')).toBeTruthy()
    expect(mondays()).toEqual(['2027-01-04'])
    await user.click(button('Lista'))
    expect(await row(/Carmen/)).toBeTruthy()
  })

  it('shows that it is loading', async () => {
    const { user } = open()
    await row(/Carmen/)
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    await user.click(button('Semana'))
    expect(await screen.findByRole('status', { name: 'Cargando' })).toBeTruthy()
  })

  it('loads again after a failure', async () => {
    const { user, routes } = await openWeek({ [WEEK_LIST]: refused(500, 'internal') })
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    routes[WEEK_LIST] = ok(WEEK)
    await user.click(retry)
    expect(await daySection('jue 24 dic')).toBeTruthy()
  })

  const [monday, ...rest] = WEEK.days
  const broken = { id: 'r1', status: 'pending', name: 'Otero', party_size: '8', starts_at: '' }
  it.each([
    ['there are no days', { ...WEEK, days: undefined }],
    ['a day is missing', { ...WEEK, days: rest }],
    ['there is a day too many', { ...WEEK, days: [...WEEK.days, monday] }],
    ['a total is missing', { ...WEEK, days: [{ ...monday, people: undefined }, ...rest] }],
    ['a reservation is broken', { ...WEEK, days: [{ ...monday, items: [broken] }, ...rest] }],
  ])('offers to load again when %s', async (_name, body) => {
    await openWeek({ [WEEK_LIST]: ok(body) })
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeTruthy()
    await expect(loadWeek('2026-12-24')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('says when it is not allowed, with no retry', async () => {
    await openWeek({ [WEEK_LIST]: refused(403, 'forbidden') })
    expect(await screen.findByText('No tienes permiso para ver las reservas.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('goes to sign-in when the session is over', async () => {
    await openWeek({ [WEEK_LIST]: refused(401, 'unauthorized') })
    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})

describe('a new reservation', () => {
  async function openForm(routes = {}) {
    const api = open(routes)
    await row(/Carmen/)
    await api.user.click(button('Nueva reserva'))
    return api
  }
  const save = () => button('Guardar reserva')

  it('writes one with the least', async () => {
    const { user, sent, queries } = await openForm({ [CREATE]: ok({}, 201) })
    await user.type(dialog().getByLabelText('Nombre'), ' Familia Otero ')
    await user.click(save())
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent(CREATE)).toEqual([
      {
        name: 'Familia Otero',
        party_size: 2,
        starts_at: '2026-12-24T20:00:00.000Z',
        zone: 'any',
        source: 'phone',
        notify: false,
      },
    ])
    await vi.waitFor(() => expect(queries(LIST)).toHaveLength(2))
  })

  it('writes one with everything, and goes to its day', async () => {
    const { user, sent, queries } = await openForm({ [CREATE]: ok({}, 201) })
    await user.type(dialog().getByLabelText('Nombre'), 'Otero')
    await user.type(dialog().getByLabelText('Teléfono'), '600 000 002')
    fireEvent.change(dialog().getByLabelText('Personas'), { target: { value: '12' } })
    fireEvent.change(dialog().getByLabelText('Día'), { target: { value: '2026-12-26' } })
    fireEvent.change(dialog().getByLabelText('Hora'), { target: { value: '13:30' } })
    await user.selectOptions(dialog().getByLabelText('Zona'), 'Terraza')
    await user.type(dialog().getByLabelText('Mesa'), 'T3')
    await user.selectOptions(dialog().getByLabelText('Origen'), 'WhatsApp')
    await user.type(dialog().getByLabelText('Notas'), 'Silla de bebé')
    await user.click(dialog().getByRole('checkbox'))
    await user.click(save())
    await vi.waitFor(() => expect(queries(LIST).at(-1)).toBe('date=2026-12-26'))
    expect(sent(CREATE)).toEqual([
      {
        name: 'Otero',
        phone: '600 000 002',
        party_size: 12,
        starts_at: '2026-12-26T12:30:00.000Z',
        zone: 'terrace',
        table_label: 'T3',
        note: 'Silla de bebé',
        source: 'whatsapp',
        notify: true,
      },
    ])
  })

  it('checks the form before it sends', async () => {
    const { user, sent } = await openForm()
    const says = (words: RegExp) => expect(dialog().getByRole('alert').textContent).toMatch(words)
    await user.click(save())
    says(/nombre/)
    await user.type(dialog().getByLabelText('Nombre'), 'Otero')
    await user.click(dialog().getByRole('checkbox'))
    await user.click(save())
    says(/hace falta un teléfono/)
    await user.type(dialog().getByLabelText('Teléfono'), '12')
    await user.click(save())
    says(/Revisa el teléfono/)
    await user.type(dialog().getByLabelText('Teléfono'), '3456789')
    for (const people of ['0', '61', '1.5']) {
      fireEvent.change(dialog().getByLabelText('Personas'), { target: { value: people } })
      await user.click(save())
      says(/de 1 a 60/)
    }
    fireEvent.change(dialog().getByLabelText('Personas'), { target: { value: '3' } })
    fireEvent.change(dialog().getByLabelText('Hora'), { target: { value: '' } })
    await user.click(save())
    says(/día y la hora/)
    expect(sent(CREATE)).toEqual([])
    await user.click(button('Cancelar'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when the bar is closed then', async () => {
    const { user } = await openForm({ [CREATE]: refused(409, 'closed_hours') })
    await user.type(dialog().getByLabelText('Nombre'), 'Otero')
    await user.click(save())
    expect(await screen.findByText('El bar está cerrado a esa hora.')).toBeTruthy()
  })
})
