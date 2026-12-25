// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { openPage } from '../../../test/content-page-harness'
import {
  CLOCK_IN,
  CLOCK_OUT,
  CORRECTED,
  DECEMBER,
  entry,
  FORGOTTEN,
  json,
  LIST,
  listsAsked,
  NOW,
  OPEN,
  OVERNIGHT,
  PEOPLE,
  refusal,
  sentTo,
  stubTimeclockApi,
  SUPERSEDED,
  type Answer,
} from '../../../test/timeclock-api'
import { TimeclockPage } from './TimeclockPage'

const CORRECT_IAGO = `PATCH /api/v1/timeclock/entries/${OVERNIGHT.id}`
const NEEDS_REASON = 'Escribe el motivo: queda en el historial para inspección.'
const REASON = 'La tablet de la barra estaba sin batería'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const open = () => openPage(<TimeclockPage />, ['schedule.manage', 'timeclock.self'])
const button = (name: string) => screen.findByRole('button', { name })
const dialog = () => screen.getByRole('dialog')
const inDialog = (name: string) => within(dialog()).getByRole('button', { name })
const field = (name: string | RegExp) => within(dialog()).getByLabelText<HTMLInputElement>(name)
const dialogGone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const tile = (name: string) => screen.getByRole('region', { name }).textContent

const rows = async () => {
  const table = await screen.findByRole('table', { name: 'Registro de jornada' })
  return within(table).getAllByRole('row').slice(1)
}
const rowsOf = async (person: string) =>
  (await rows()).filter((row) => within(row).queryByText(person) !== null)
const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

async function openCorrection(user: UserEvent, person: string) {
  const [row] = await rowsOf(person)
  const opener = within(row).getByRole('button', { name: /^Corregir/ })
  await user.click(opener)
  return opener
}

describe('the record of the month', () => {
  it('asks for this month in Madrid and names the columns', async () => {
    vi.setSystemTime('2026-12-31T23:30:00Z')
    const fetcher = stubTimeclockApi([entry({ clock_in_at: '2026-12-31T23:10:00.000Z' })])
    open()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Registro de jornada' }),
    ).toBeDefined()
    expect(await rows()).toHaveLength(1)
    expect(listsAsked(fetcher)[0].month).toBe('2027-01')
    const headers = screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers.slice(0, 8)).toEqual([
      'Persona',
      'Día',
      'Entrada',
      'Salida',
      'Total',
      'Origen',
      'Motivo de corrección',
      'Estado',
    ])
  })

  it('labels the cells of its table for the phone cards', async () => {
    stubTimeclockApi([OPEN])
    open()
    await rows()
    const table = screen.getByRole('table', { name: 'Registro de jornada' })
    expect(table.hasAttribute('data-phone-cards')).toBe(true)
    expect(table.style.getPropertyValue('--h1')).toBe('"Persona"')
  })

  it('shows an open entry with the time it has run', async () => {
    stubTimeclockApi([OPEN])
    open()
    const [row] = await rows()
    const [person, day, clockIn, clockOut, total, origin, reason, state] = cellsOf(row)
    expect([person, day, clockIn, clockOut, reason, state]).toEqual([
      'Brais Otero',
      'mar 22 dic',
      '17:48',
      '—',
      '—',
      'Fichado',
    ])
    expect(total).toContain('2 h 12 min')
    expect(total).toContain('en curso')
    expect(origin).toContain('PIN')
  })

  it('counts a shift past midnight whole, on the day it started', async () => {
    stubTimeclockApi([OVERNIGHT])
    open()
    const [row] = await rows()
    const [, day, clockIn, clockOut, total, , , state] = cellsOf(row)
    expect([day, clockIn, clockOut, total, state]).toEqual([
      'lun 21 dic',
      '18:28',
      '00:48',
      '6 h 20 min',
      'Cerrado',
    ])
  })

  it('shows a correction with its reason next to the original it replaced', async () => {
    stubTimeclockApi([CORRECTED, SUPERSEDED])
    open()
    const found = await rows()
    expect(found).toHaveLength(2)
    const [corrected, original] = found.map(cellsOf)
    expect(corrected[4]).toBe('4 h 40 min')
    expect(corrected[5]).toContain('Panel')
    expect(corrected[6]).toContain('Olvidó fichar la salida')
    expect(corrected[7]).toBe('Corregido')
    expect(original[3]).toBe('—')
    expect(original[7]).toBe('Sustituido')
    expect(within(found[0]).getByRole('button', { name: /^Corregir/ })).toBeDefined()
    expect(within(found[1]).queryByRole('button')).toBeNull()
  })

  it('shows a reason as text, never as markup', async () => {
    const reason = '<img src=x onerror=alert(1)>'
    stubTimeclockApi([{ ...CORRECTED, edit_reason: reason }])
    open()
    const [row] = await rows()
    expect(row.textContent).toContain(reason)
    expect(row.querySelector('img')).toBeNull()
  })

  it('leaves the superseded rows out of the tiles', async () => {
    const chain = [
      entry({ ...CORRECTED, id: 'entry-6', superseded: true }),
      entry({ ...CORRECTED, id: 'entry-7', corrects_id: 'entry-6' }),
    ]
    stubTimeclockApi([OPEN, OVERNIGHT, FORGOTTEN, SUPERSEDED, ...chain])
    open()
    await rows()
    expect(tile('Fichados ahora')).toMatch(/^Fichados ahora\s*2(?!\d)/)
    expect(tile('Horas del mes')).toMatch(/^Horas del mes\s*11 h/)
    expect(tile('Correcciones del mes')).toMatch(/^Correcciones del mes\s*1(?!\d)/)
    expect(tile('Sin fichar salida')).toMatch(/^Sin fichar salida\s*1(?!\d)/)
  })

  it.each([
    ['exactly 16 hours', '2026-12-22T03:00:00.000Z', 0],
    ['a minute more than 16 hours', '2026-12-22T02:59:00.000Z', 1],
  ])('counts as forgotten an entry open for %s: %s', async (_case, clockIn, count) => {
    stubTimeclockApi([entry({ clock_in_at: clockIn })])
    open()
    await rows()
    expect(tile('Sin fichar salida')).toMatch(new RegExp(`^Sin fichar salida\\s*${count}(?!\\d)`))
  })

  it('says when nobody has clocked in', async () => {
    stubTimeclockApi([])
    open()
    expect(await screen.findByText('Nadie ha fichado este mes')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('filters by person', async () => {
    stubTimeclockApi()
    const user = open()
    expect(await rows()).toHaveLength(DECEMBER.length)
    await user.selectOptions(screen.getByLabelText('Persona'), 'Iago Lema')
    await waitFor(async () => expect(await rows()).toHaveLength(1))
    expect(await rowsOf('Iago Lema')).toHaveLength(1)
    await user.selectOptions(screen.getByLabelText('Persona'), 'Todas')
    await waitFor(async () => expect(await rows()).toHaveLength(DECEMBER.length))
  })

  it('loads another month', async () => {
    const november = entry({ id: 'entry-9', clock_in_at: '2026-11-20T17:02:00.000Z' })
    const fetcher = stubTimeclockApi([...DECEMBER, november])
    const user = open()
    await rows()
    await user.selectOptions(screen.getByLabelText('Mes'), 'noviembre 2026')
    await waitFor(async () => expect(await rows()).toHaveLength(1))
    expect(cellsOf((await rows())[0])[1]).toBe('vie 20 nov')
    expect(listsAsked(fetcher).at(-1)?.month).toBe('2026-11')
  })

  it.each([
    ['the server fails', json({}, 503)],
    ['the answer has the wrong shape', json({ items: [{}], people: [] })],
  ])('can be loaded again when %s', async (_case, fail) => {
    const overrides: Record<string, Answer> = { [LIST]: fail }
    stubTimeclockApi(DECEMBER, overrides)
    const user = open()
    const retry = await button('Reintentar')
    delete overrides[LIST]
    await user.click(retry)
    expect(await rows()).toHaveLength(DECEMBER.length)
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTimeclockApi([], { [LIST]: json({}, 401) })
    open()
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('shows Sin acceso with timeclock.self only', async () => {
    stubTimeclockApi()
    openPage(<TimeclockPage />, ['timeclock.self', 'staff.manage'])
    expect(await screen.findByRole('heading', { name: 'Sin acceso' })).toBeDefined()
    expect(screen.queryByText('Brais Otero')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fichar por alguien' })).toBeNull()
  })
})

describe('the correction of an entry', () => {
  it('starts from the times of the entry in Madrid', async () => {
    stubTimeclockApi()
    const user = open()
    await openCorrection(user, 'Iago Lema')
    expect(dialog().textContent).toContain('Iago Lema')
    expect(field('Entrada').type).toBe('datetime-local')
    expect(field('Entrada').value).toBe('2026-12-21T18:28')
    expect(field('Salida').value).toBe('2026-12-22T00:48')
  })

  it.each(['', '   '])('sends nothing with "%s" as reason', async (reason) => {
    const fetcher = stubTimeclockApi()
    const user = open()
    await openCorrection(user, 'Iago Lema')
    fireEvent.change(field('Salida'), { target: { value: '2026-12-22T01:30' } })
    fireEvent.change(field(/^Motivo/), { target: { value: reason } })
    await user.click(inDialog('Guardar corrección'))
    expect(await within(dialog()).findByText(NEEDS_REASON)).toBeDefined()
    expect(sentTo(fetcher, CORRECT_IAGO)).toEqual([])
  })

  it('sends nothing when no time has changed', async () => {
    const fetcher = stubTimeclockApi()
    const user = open()
    await openCorrection(user, 'Iago Lema')
    await user.type(field(/^Motivo/), REASON)
    await user.click(inDialog('Guardar corrección'))
    expect(dialog()).toBeDefined()
    expect(sentTo(fetcher, CORRECT_IAGO)).toEqual([])
  })

  it.each([
    ['Entrada', '2026-12-21T18:00', 'clock_in_at', '2026-12-21T17:00:00.000Z'],
    ['Salida', '2026-12-22T01:30', 'clock_out_at', '2026-12-22T00:30:00.000Z'],
  ])('sends only the %s that changed and loads the list again', async (label, typed, key, sent) => {
    const entries = [OVERNIGHT]
    const fetcher = stubTimeclockApi(entries, {
      [CORRECT_IAGO]: () => {
        entries.push({ ...CORRECTED, id: 'entry-8', edit_reason: REASON })
        return json(CORRECTED)()
      },
    })
    const user = open()
    await openCorrection(user, 'Iago Lema')
    fireEvent.change(field(label), { target: { value: typed } })
    await user.type(field(/^Motivo/), REASON)
    await user.click(inDialog('Guardar corrección'))
    await dialogGone()
    const [body] = sentTo(fetcher, CORRECT_IAGO)
    expect(Object.keys(body).sort()).toEqual([key, 'reason'].sort())
    expect(new Date(body[key]).toISOString()).toBe(sent)
    expect(body.reason).toBe(REASON)
    expect(await screen.findByText(new RegExp(REASON))).toBeDefined()
  })

  it('closes a forgotten entry in summer time', async () => {
    vi.setSystemTime('2026-07-11T10:00:00Z')
    const july = entry({ clock_in_at: '2026-07-10T16:00:00.000Z' })
    const path = `PATCH /api/v1/timeclock/entries/${july.id}`
    const fetcher = stubTimeclockApi([july], { [path]: json(july) })
    const user = open()
    await openCorrection(user, 'Brais Otero')
    expect(field('Entrada').value).toBe('2026-07-10T18:00')
    expect(field('Salida').value).toBe('')
    fireEvent.change(field('Salida'), { target: { value: '2026-07-11T01:00' } })
    await user.type(field(/^Motivo/), REASON)
    await user.click(inDialog('Guardar corrección'))
    await dialogGone()
    const [body] = sentTo(fetcher, path)
    expect(new Date(body.clock_out_at).toISOString()).toBe('2026-07-10T23:00:00.000Z')
    expect(body).not.toHaveProperty('clock_in_at')
  })

  it('sends one correction for two quick presses', async () => {
    let release: (answer: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => (release = resolve))
    const fetcher = stubTimeclockApi(DECEMBER, { [CORRECT_IAGO]: () => pending })
    const user = open()
    await openCorrection(user, 'Iago Lema')
    fireEvent.change(field('Salida'), { target: { value: '2026-12-22T01:30' } })
    await user.type(field(/^Motivo/), REASON)
    const save = inDialog('Guardar corrección')
    fireEvent.click(save)
    fireEvent.click(save)
    await waitFor(() => expect(sentTo(fetcher, CORRECT_IAGO)).toHaveLength(1))
    release(json(CORRECTED)())
    await dialogGone()
    expect(sentTo(fetcher, CORRECT_IAGO)).toHaveLength(1)
  })

  it.each([
    ['the times are refused', refusal(400, 'validation_error')],
    ['it was corrected before', refusal(409, 'entry_superseded')],
    ['it is refused', refusal(403, 'forbidden')],
    ['the service is down', refusal(503, 'identity_unavailable')],
  ])('says so and keeps what was typed when %s', async (_case, answer) => {
    stubTimeclockApi(DECEMBER, { [CORRECT_IAGO]: answer })
    const user = open()
    await openCorrection(user, 'Iago Lema')
    fireEvent.change(field('Salida'), { target: { value: '2026-12-22T01:30' } })
    await user.type(field(/^Motivo/), REASON)
    await user.click(inDialog('Guardar corrección'))
    const alert = await within(dialog()).findByRole('alert')
    expect(alert.textContent).not.toBe('')
    expect(alert.textContent).not.toContain('server words')
    expect(field(/^Motivo/).value).toBe(REASON)
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTimeclockApi(DECEMBER, { [CORRECT_IAGO]: json({}, 401) })
    const user = open()
    await openCorrection(user, 'Iago Lema')
    fireEvent.change(field('Salida'), { target: { value: '2026-12-22T01:30' } })
    await user.type(field(/^Motivo/), REASON)
    await user.click(inDialog('Guardar corrección'))
    expect(await screen.findByText('Login page')).toBeDefined()
  })
})

describe('a punch for somebody else', () => {
  async function fill(user: UserEvent, person: string, kind: string, reason = REASON) {
    await rows()
    await user.click(await button('Fichar por alguien'))
    await user.selectOptions(field('Persona'), person)
    await user.click(inDialog(kind))
    if (reason) await user.type(field(/^Motivo/), reason)
    await user.click(inDialog('Registrar'))
  }

  it('offers the active people', async () => {
    stubTimeclockApi()
    const user = open()
    await rows()
    await user.click(await button('Fichar por alguien'))
    expect(screen.getByRole('dialog', { name: 'Fichar por alguien' })).toBeDefined()
    for (const { name } of PEOPLE) {
      expect(within(dialog()).getByRole('option', { name })).toBeDefined()
    }
  })

  it.each([
    ['Entrada', CLOCK_IN, 'staff-sabela', 'Sabela Couto', 201],
    ['Salida', CLOCK_OUT, 'staff-brais', 'Brais Otero', 200],
  ])('registers the %s with its reason', async (kind, key, id, name, status) => {
    const fetcher = stubTimeclockApi(DECEMBER, { [key]: json(OPEN, status) })
    const user = open()
    await rows()
    const before = listsAsked(fetcher).length
    await fill(user, name, kind)
    await dialogGone()
    expect(sentTo(fetcher, key)).toEqual([{ staff_id: id, reason: REASON }])
    await waitFor(() => expect(listsAsked(fetcher).length).toBeGreaterThan(before))
  })

  it('sends nothing without a reason', async () => {
    const fetcher = stubTimeclockApi()
    const user = open()
    await fill(user, 'Sabela Couto', 'Entrada', '')
    expect(dialog()).toBeDefined()
    expect(sentTo(fetcher, CLOCK_IN)).toEqual([])
  })

  it.each([
    ['the person is already clocked in', refusal(409, 'already_clocked_in')],
    ['the person is unknown', refusal(404, 'not_found')],
    ['the service is down', refusal(503, 'identity_unavailable')],
  ])('says so and stays open when %s', async (_case, answer) => {
    stubTimeclockApi(DECEMBER, { [CLOCK_IN]: answer })
    const user = open()
    await fill(user, 'Brais Otero', 'Entrada')
    const alert = await within(dialog()).findByRole('alert')
    expect(alert.textContent).not.toBe('')
    expect(field(/^Motivo/).value).toBe(REASON)
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTimeclockApi(DECEMBER, { [CLOCK_IN]: json({}, 401) })
    const user = open()
    await fill(user, 'Sabela Couto', 'Entrada')
    expect(await screen.findByText('Login page')).toBeDefined()
  })
})

describe('the export of the month', () => {
  const queryOf = (name: string) => {
    const link = within(dialog()).getByRole<HTMLAnchorElement>('link', { name })
    const { pathname, searchParams } = new URL(link.href)
    return [pathname, Object.fromEntries(searchParams)]
  }

  it('links the files of the month for everyone', async () => {
    stubTimeclockApi()
    const user = open()
    await rows()
    await user.click(await button('Exportar mes'))
    const path = '/api/v1/timeclock/entries'
    expect(queryOf('Descargar CSV')).toEqual([path, { month: '2026-12', format: 'csv' }])
    expect(queryOf('Descargar PDF')).toEqual([path, { month: '2026-12', format: 'pdf' }])
    expect(
      within(dialog()).getByText(
        'Incluye las correcciones, los registros originales y el total de horas de cada persona.',
      ),
    ).toBeTruthy()
  })

  it('links the files of the month and person chosen', async () => {
    stubTimeclockApi()
    const user = open()
    await rows()
    await user.selectOptions(screen.getByLabelText('Persona'), 'Iago Lema')
    await user.selectOptions(screen.getByLabelText('Mes'), 'noviembre 2026')
    await user.click(await button('Exportar mes'))
    expect(queryOf('Descargar CSV')[1]).toEqual({
      month: '2026-11',
      format: 'csv',
      staff_id: 'staff-iago',
    })
  })
})

describe('the dialogs of the record', () => {
  const OPENERS: [string, (user: UserEvent) => Promise<HTMLElement>][] = [
    ['the correction', (user) => openCorrection(user, 'Iago Lema')],
    [
      'the punch for somebody else',
      async (user) => {
        const opener = await button('Fichar por alguien')
        await user.click(opener)
        return opener
      },
    ],
  ]

  it.each(OPENERS)('%s closes with Cancelar and with Escape', async (_name, openIt) => {
    const fetcher = stubTimeclockApi()
    const user = open()
    for (const way of ['Cancelar', 'Escape']) {
      const opener = await openIt(user)
      expect(dialog().contains(document.activeElement)).toBe(true)
      if (way === 'Escape') await user.keyboard('{Escape}')
      else await user.click(inDialog(way))
      await dialogGone()
      expect(document.activeElement).toBe(opener)
    }
    expect(fetcher.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true)
  })

  it.each(OPENERS)('%s keeps Tab inside', async (_name, openIt) => {
    stubTimeclockApi()
    const user = open()
    await openIt(user)
    for (let presses = 0; presses < 10; presses += 1) {
      await user.tab()
      expect(dialog().contains(document.activeElement)).toBe(true)
    }
  })
})
