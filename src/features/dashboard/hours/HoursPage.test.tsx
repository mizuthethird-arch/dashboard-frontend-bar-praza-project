// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { CLOSURE, CODE, json, PAUSE, RULES, stubHoursApi, ZONE } from '../../../test/hours-api'
import { LOGIN_ROUTE } from '../../auth/routes'
import { createDashboardApi } from '../api/client'
import { DashboardServices } from '../api/services'
import { HoursPage } from './HoursPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(permissions?: string[]) {
  const base = createDashboardApi('mock')
  const api = permissions
    ? { ...base, me: async () => ({ ...(await base.me()), permissions }) }
    : base
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <DashboardServices.Provider value={{ api, connect: () => () => {} }}>
            <HoursPage />
          </DashboardServices.Provider>
        ),
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return userEvent.setup()
}

type User = ReturnType<typeof userEvent.setup>

const sent = (fetcher: ReturnType<typeof stubHoursApi>, method: string) =>
  fetcher.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([url, init]) => ({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined }))

const card = async (name: string) => within(await screen.findByRole('region', { name }))
const find = async (name: string, label: string) => (await card(name)).findByLabelText(label)
const press = async (user: User, name: string, button: string) =>
  user.click(await (await card(name)).findByRole('button', { name: button }))
const set = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } })

const WEEK_CARD = 'Horario semanal'
const CLOSURES = 'Cierres especiales'
const RULES_CARD = 'Reglas de pedido'
const FLOOR = 'Mesas y zonas'
const FAQS = 'Preguntas frecuentes'
const CODES = 'Códigos de demostración'
const PREP = 'Preparación mínima (minutos)'

describe('weekly hours', () => {
  it('saves the seven days as shown', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await user.click(await find(WEEK_CARD, 'Lunes abierto'))
    set(await find(WEEK_CARD, 'Lunes abre'), '13:00')
    set(await find(WEEK_CARD, 'Lunes cierra'), '23:00')
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(await screen.findByText('Horario guardado.')).toBeDefined()
    const { days } = sent(fetcher, 'PUT')[0].body
    expect(days).toHaveLength(7)
    expect(days[0]).toEqual({
      weekday: 1,
      is_open: true,
      opens_at: '13:00',
      closes_at: '23:00',
      second_opens_at: null,
      second_closes_at: null,
    })
  })

  it('saves a day with a break as two shifts, and removes the second one', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, WEEK_CARD, 'Añadir segundo turno el Martes')
    set(await find(WEEK_CARD, 'Martes abre'), '10:00')
    set(await find(WEEK_CARD, 'Martes cierra'), '14:00')
    set(await find(WEEK_CARD, 'Martes segundo turno abre'), '19:00')
    set(await find(WEEK_CARD, 'Martes segundo turno cierra'), '02:00')
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(sent(fetcher, 'PUT')[0].body.days[1]).toMatchObject({
      closes_at: '14:00',
      second_opens_at: '19:00',
      second_closes_at: '02:00',
    })
    await press(user, WEEK_CARD, 'Quitar segundo turno el Martes')
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(sent(fetcher, 'PUT')[1].body.days[1]).toMatchObject({
      second_opens_at: null,
      second_closes_at: null,
    })
  })

  it.each([
    ['14:00', '', '02:00', 'necesita hora de apertura y de cierre'],
    ['14:00', '19:00', '', 'necesita hora de apertura y de cierre'],
    ['14:00', '13:00', '02:00', 'empieza después'],
    ['09:00', '19:00', '02:00', 'empieza después'],
  ])('refuses a break closing %s, back "%s" to "%s"', async (closes, from, to, words) => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, WEEK_CARD, 'Añadir segundo turno el Martes')
    set(await find(WEEK_CARD, 'Martes abre'), '10:00')
    set(await find(WEEK_CARD, 'Martes cierra'), closes)
    set(await find(WEEK_CARD, 'Martes segundo turno abre'), from)
    set(await find(WEEK_CARD, 'Martes segundo turno cierra'), to)
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(screen.getByRole('alert').textContent).toContain(words)
    expect(sent(fetcher, 'PUT')).toHaveLength(0)
  })

  it('asks for both times of an open day and sends nothing', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await user.click(await find(WEEK_CARD, 'Lunes abierto'))
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(screen.getByRole('alert').textContent).toContain('hora de apertura y de cierre')
    expect(sent(fetcher, 'PUT')).toHaveLength(0)
  })

  it('shows every day closed for a week that was never published', async () => {
    stubHoursApi({ 'GET /api/v1/venue/hours': json({ weekly: [] }) })
    open()
    expect(((await find(WEEK_CARD, 'Lunes abierto')) as HTMLInputElement).checked).toBe(false)
  })

  it('keeps what was typed when the save fails', async () => {
    stubHoursApi({ 'PUT /api/v1/venue/hours': () => Promise.reject(new Error('down')) })
    const user = open()
    set(await find(WEEK_CARD, 'Martes abre'), '09:30')
    await press(user, WEEK_CARD, 'Guardar horario')
    expect((await screen.findByRole('alert')).textContent).toContain('No pudimos conectar')
    expect(((await find(WEEK_CARD, 'Martes abre')) as HTMLInputElement).value).toBe('09:30')
  })
})

describe('closures', () => {
  it('adds a closed day and special hours', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    set(await find(CLOSURES, 'Fecha'), '2027-12-31')
    await press(user, CLOSURES, 'Añadir cierre')
    await user.click(await find(CLOSURES, 'Cerrado todo el día'))
    set(await find(CLOSURES, 'Fecha'), '2028-01-01')
    set(await find(CLOSURES, 'Abre'), '18:00')
    set(await find(CLOSURES, 'Cierra'), '02:00')
    await user.type(await find(CLOSURES, 'Nota'), 'Ano Novo')
    await press(user, CLOSURES, 'Añadir cierre')
    expect(sent(fetcher, 'POST').map((call) => call.body)).toEqual([
      { date: '2027-12-31', closed_all_day: true, note: null },
      {
        date: '2028-01-01',
        closed_all_day: false,
        opens_at: '18:00',
        closes_at: '02:00',
        note: 'Ano Novo',
      },
    ])
  })

  it('needs a date, and both times for special hours', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, CLOSURES, 'Añadir cierre')
    expect(screen.getByRole('alert').textContent).toContain('Elige la fecha')
    set(await find(CLOSURES, 'Fecha'), '2027-12-31')
    await user.click(await find(CLOSURES, 'Cerrado todo el día'))
    await press(user, CLOSURES, 'Añadir cierre')
    expect(screen.getByRole('alert').textContent).toContain('hora de apertura y de cierre')
    expect(sent(fetcher, 'POST')).toHaveLength(0)
  })

  it('removes one, and says when there are none', async () => {
    const special = { ...CLOSURE, id: 'b', date: '2027-12-26', closed_all_day: false, note: null }
    let closures: object[] = [CLOSURE, { ...special, opens_at: '18:00', closes_at: '23:00' }]
    const fetcher = stubHoursApi({
      'GET /api/v1/venue/closures': () => json({ closures })(),
      'DELETE /api/v1/venue/closures/closure-1': () => {
        closures = []
        return json({ id: 'closure-1' })()
      },
    })
    const user = open()
    expect(await screen.findByText('18:00 a 23:00')).toBeDefined()
    await press(user, CLOSURES, 'Quitar cierre del 24/12/2027')
    expect(await screen.findByText('No hay cierres previstos.')).toBeDefined()
    expect(sent(fetcher, 'DELETE')[0].url).toBe('/api/v1/venue/closures/closure-1')
  })

  it('explains a refused date', async () => {
    stubHoursApi({ 'POST /api/v1/venue/closures': json({}, 422) })
    const user = open()
    set(await find(CLOSURES, 'Fecha'), '2027-12-24')
    await press(user, CLOSURES, 'Añadir cierre')
    expect((await screen.findByRole('alert')).textContent).toContain('Revisa los datos')
  })
})

describe('order rules', () => {
  it('saves the four numbers', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    set(await find(RULES_CARD, PREP), '25')
    await press(user, RULES_CARD, 'Guardar reglas')
    expect(await screen.findByText('Reglas guardadas.')).toBeDefined()
    expect(sent(fetcher, 'PATCH')[0].body).toEqual({ ...RULES, min_prep_minutes: 25 })
  })

  it.each(['4', '121', '', '5.5'])('refuses "%s" minutes of preparation', async (value) => {
    const fetcher = stubHoursApi()
    const user = open()
    set(await find(RULES_CARD, PREP), value)
    await press(user, RULES_CARD, 'Guardar reglas')
    expect(screen.getByRole('alert').textContent).toContain('entre 5 y 120')
    expect(sent(fetcher, 'PATCH')).toHaveLength(0)
  })
})

describe('pause history', () => {
  it('lists when, who and why, also for a pause with no end', async () => {
    const endless = { ...PAUSE, id: 'p2', ended_at: null, resume_at: null, reason: null }
    stubHoursApi({ 'GET /api/v1/venue/pauses': json({ pauses: [PAUSE, endless] }) })
    open()
    const history = await card('Historial de pausas')
    expect(await history.findByText('Cocina llena')).toBeDefined()
    expect(history.getByText(/21:00 a 21:10/)).toBeDefined()
    expect(history.getByText(/sin hora de fin/)).toBeDefined()
  })

  it('shows the planned end of a pause that ran out, and the empty state', async () => {
    stubHoursApi({ 'GET /api/v1/venue/pauses': json({ pauses: [{ ...PAUSE, ended_at: null }] }) })
    open()
    expect(await screen.findByText(/21:00 a 21:15/)).toBeDefined()
    cleanup()
    stubHoursApi({ 'GET /api/v1/venue/pauses': json({ pauses: [] }) })
    open()
    expect(await screen.findByText('Todavía no hay pausas.')).toBeDefined()
  })
})

describe('tables and zones', () => {
  it('adds a zone and a table, edits, and saves the floor', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, FLOOR, 'Añadir zona')
    await user.type(await find(FLOOR, 'Nombre de la zona 2'), 'Barra')
    await press(user, FLOOR, 'Añadir mesa a la zona 2')
    await user.type(await find(FLOOR, 'Mesa 1 de la zona 2'), 'B1')
    set(await find(FLOOR, 'Plazas de la mesa 1 de la zona 1'), '6')
    await user.click(await find(FLOOR, 'Mesa 1 de la zona 1 en uso'))
    await press(user, FLOOR, 'Guardar mesas')
    expect(await screen.findByText('Mesas guardadas.')).toBeDefined()
    expect(sent(fetcher, 'PUT')[0].body.zones).toEqual([
      { ...ZONE, tables: [{ ...ZONE.tables[0], seats: 6, is_active: false }] },
      { name: 'Barra', tables: [{ label: 'B1', seats: null, is_active: true }] },
    ])
  })

  it('keeps the saved message and the new ids after adding a zone', async () => {
    const added = { id: 'zone-2', name: 'Barra', tables: [] }
    const fetcher = stubHoursApi({ 'PUT /api/v1/tables': json({ zones: [ZONE, added] }) })
    const user = open()
    await press(user, FLOOR, 'Añadir zona')
    await user.type(await find(FLOOR, 'Nombre de la zona 2'), 'Barra')
    await press(user, FLOOR, 'Guardar mesas')
    expect(await screen.findByText('Mesas guardadas.')).toBeDefined()
    await press(user, FLOOR, 'Guardar mesas')
    expect(sent(fetcher, 'PUT')[1].body.zones[1].id).toBe('zone-2')
    expect(screen.getByText('Mesas guardadas.')).toBeDefined()
  })

  it('removes a table and a zone', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, FLOOR, 'Quitar mesa 1 de la zona 1')
    await press(user, FLOOR, 'Quitar zona 1')
    expect(screen.getByText('Todavía no hay zonas.')).toBeDefined()
    await press(user, FLOOR, 'Guardar mesas')
    expect(sent(fetcher, 'PUT')[0].body).toEqual({ zones: [] })
  })

  it.each([
    ['', 'T1'],
    ['Terraza', ''],
  ])('needs names (zone "%s", table "%s")', async (zone, label) => {
    const fetcher = stubHoursApi()
    const user = open()
    set(await find(FLOOR, 'Nombre de la zona 1'), zone)
    set(await find(FLOOR, 'Mesa 1 de la zona 1'), label)
    await press(user, FLOOR, 'Guardar mesas')
    expect(screen.getByRole('alert').textContent).toContain('necesitan un nombre')
    expect(sent(fetcher, 'PUT')).toHaveLength(0)
  })

  it('refuses a repeated table name', async () => {
    stubHoursApi()
    const user = open()
    await press(user, FLOOR, 'Añadir mesa a la zona 1')
    await user.type(await find(FLOOR, 'Mesa 2 de la zona 1'), 't1')
    await press(user, FLOOR, 'Guardar mesas')
    expect(screen.getByRole('alert').textContent).toContain('no se puede repetir')
  })

  it('is read only without settings.manage', async () => {
    stubHoursApi()
    open(['hours.manage', 'orders.view'])
    expect((await find(FLOOR, 'Nombre de la zona 1')).matches(':disabled')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Guardar mesas' })).toBeNull()
  })
})

describe('questions', () => {
  it('adds, reorders and removes, then saves in order', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, FAQS, 'Añadir pregunta')
    await user.selectOptions(await find(FAQS, 'Idioma 2'), 'gl')
    await user.type(await find(FAQS, 'Pregunta 2'), 'Hai wifi?')
    await user.type(await find(FAQS, 'Respuesta 2'), 'Si.')
    await user.click(await find(FAQS, 'Publicada 2'))
    await press(user, FAQS, 'Subir pregunta 2')
    await press(user, FAQS, 'Guardar preguntas')
    expect(await screen.findByText('Preguntas guardadas.')).toBeDefined()
    expect(sent(fetcher, 'PUT')[0].body.faqs[0]).toEqual({
      locale: 'gl',
      question: 'Hai wifi?',
      answer: 'Si.',
      is_published: false,
    })
    await press(user, FAQS, 'Quitar pregunta 2')
    await press(user, FAQS, 'Quitar pregunta 1')
    expect(screen.getByText('Todavía no hay preguntas.')).toBeDefined()
  })

  it('needs a question and an answer', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await press(user, FAQS, 'Añadir pregunta')
    await press(user, FAQS, 'Guardar preguntas')
    expect(screen.getByRole('alert').textContent).toContain('pregunta y respuesta')
    expect(sent(fetcher, 'PUT')).toHaveLength(0)
  })
})

describe('demo codes', () => {
  it('creates a code and shows it once', async () => {
    const fetcher = stubHoursApi()
    const user = open()
    await user.type(await find(CODES, 'Etiqueta'), 'Feria')
    set(await find(CODES, 'Usos máximos'), '5')
    set(await find(CODES, 'Caduca el'), '2027-06-01')
    await press(user, CODES, 'Crear código')
    expect(await screen.findByText('ABC123DEF456')).toBeDefined()
    expect(sent(fetcher, 'POST')[0].body).toEqual({
      label: 'Feria',
      max_uses: 5,
      expires_at: new Date('2027-06-01T23:59:59').toISOString(),
    })
  })

  it('creates an open code and describes unlimited ones', async () => {
    const open_ = { ...CODE, label: null, max_uses: null, expires_at: null }
    const fetcher = stubHoursApi({ 'GET /api/v1/demo-codes': json({ codes: [open_] }) })
    const user = open()
    expect(await screen.findByText('1 uso, sin límite · no caduca')).toBeDefined()
    await press(user, CODES, 'Crear código')
    expect(sent(fetcher, 'POST')[0].body).toEqual({ label: null, max_uses: null, expires_at: null })
  })

  it('does not accept an answer without the code', async () => {
    stubHoursApi({ 'POST /api/v1/demo-codes': json({}) })
    const user = open()
    await press(user, CODES, 'Crear código')
    expect((await screen.findByRole('alert')).textContent).toContain('no es válida')
  })

  it('says when there are none', async () => {
    stubHoursApi({ 'GET /api/v1/demo-codes': json({ codes: [] }) })
    open()
    expect(await screen.findByText('Todavía no hay códigos.')).toBeDefined()
  })
})

describe('access and failures', () => {
  it('shows Sin acceso without hours.manage', async () => {
    stubHoursApi()
    open(['orders.view'])
    expect(await screen.findByRole('heading', { name: /sin acceso/i })).toBeDefined()
  })

  it('says which parts are not for this person', async () => {
    stubHoursApi({
      'GET /api/v1/venue/faqs/all': json({}, 403),
      'GET /api/v1/demo-codes': json({}, 403),
      'GET /api/v1/tables': json({}, 403),
    })
    open(['hours.manage'])
    expect(await screen.findByText('No tienes permiso para ver las preguntas.')).toBeDefined()
    expect(await screen.findByText('No tienes permiso para ver los códigos.')).toBeDefined()
    expect(await screen.findByText('No tienes permiso para ver las mesas.')).toBeDefined()
  })

  it('retries a part that failed to load', async () => {
    let fail = true
    stubHoursApi({
      'GET /api/v1/venue/pauses': () => (fail ? json({}, 500)() : json({ pauses: [] })()),
    })
    const user = open()
    const history = await card('Historial de pausas')
    const retry = await history.findByRole('button', { name: 'Reintentar' })
    fail = false
    await user.click(retry)
    expect(await history.findByText('Todavía no hay pausas.')).toBeDefined()
  })

  it.each([
    ['GET /api/v1/venue/hours', { weekly: 'x' }],
    ['GET /api/v1/venue/closures', {}],
    ['GET /api/v1/venue/settings', { min_prep_minutes: 'x' }],
    ['GET /api/v1/venue/pauses', { pauses: [{}] }],
    ['GET /api/v1/tables', { zones: [{}] }],
    ['GET /api/v1/venue/faqs/all', null],
    ['GET /api/v1/demo-codes', { codes: [1] }],
  ])('does not draw a malformed answer of %s', async (call, body) => {
    stubHoursApi({ [call]: json(body) })
    open()
    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeDefined()
  })

  it('goes to sign-in when a load finds no session', async () => {
    stubHoursApi({ 'GET /api/v1/venue/hours': json({}, 401) })
    open()
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('goes to sign-in when a save finds no session', async () => {
    stubHoursApi({ 'PUT /api/v1/venue/hours': json({}, 401) })
    const user = open()
    await press(user, WEEK_CARD, 'Guardar horario')
    expect(await screen.findByText('Login page')).toBeDefined()
  })
})
