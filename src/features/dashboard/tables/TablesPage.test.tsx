// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import {
  askedFor,
  FLOOR,
  json,
  PARTLY_USED,
  qrFor,
  stubTablesApi,
  tokenFor,
} from '../../../test/tables-api'
import { TablesPage } from './TablesPage'

/** The tables whose drawing was in the page each time it was printed. */
let printed: (string | undefined)[][]

beforeEach(() => {
  printed = []
  vi.stubGlobal('print', () => printed.push(drawn()))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

const QR_4 = 'POST /api/v1/tables/table-4/qr'
const SHEET = 'Crear e imprimir hoja de QR'

const open = () => openPage(<TablesPage />, ['settings.manage'])
const button = (name: string) => screen.findByRole('button', { name })
const dialog = () => screen.getByRole('dialog')
const image = (label: string) => screen.findByRole('img', { name: `Código QR de la mesa ${label}` })
const drawn = () =>
  screen
    .queryAllByRole('img', { name: /^Código QR de la mesa/ })
    .map((code) => code.getAttribute('aria-label')?.replace('Código QR de la mesa ', ''))
const confirm = () => within(dialog()).getByRole('button', { name: /^(Crear|Cambiar) e imprimir$/ })
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

describe('the tables of the bar', () => {
  it('lists every zone with its tables and counts them', async () => {
    stubTablesApi()
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Mesas y QR' })).toBeDefined()
    expect(await screen.findByText('2 zonas · 8 mesas')).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Terraza' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Interior' })).toBeDefined()
    expect(
      screen.getAllByRole('button', { name: /^Cambiar e imprimir el QR de la mesa \d$/ }),
    ).toHaveLength(8)
  })

  it('shows no table while the floor is loading', async () => {
    let release: (answer: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => (release = resolve))
    stubTablesApi(FLOOR, { 'GET /api/v1/tables': () => pending })
    open()
    await screen.findByRole('heading', { level: 1, name: 'Mesas y QR' })
    expect(screen.queryByText('Todavía no hay zonas.')).toBeNull()
    expect(screen.queryByRole('button', { name: SHEET })).toBeNull()
    release(json({ zones: FLOOR })())
    expect(await button('Cambiar e imprimir el QR de la mesa 4')).toBeDefined()
  })

  it('offers no code for a table that is not in use', async () => {
    stubTablesApi(PARTLY_USED)
    open()
    expect(await button('Cambiar e imprimir el QR de la mesa 1')).toBeDefined()
    expect(screen.getByText('Mesa 2')).toBeDefined()
    expect(
      screen.queryByRole('button', { name: 'Cambiar e imprimir el QR de la mesa 2' }),
    ).toBeNull()
  })

  it('says when there are no zones and offers no sheet', async () => {
    stubTablesApi([])
    open()
    expect(await screen.findByText('Todavía no hay zonas.')).toBeDefined()
    expect(screen.queryByRole('button', { name: SHEET })).toBeNull()
  })

  it.each([
    ['the server fails', json({}, 500)],
    ['the answer has the wrong shape', json({ zones: [{ id: 'zone-1' }] })],
  ])('can be loaded again when %s', async (_case, fail) => {
    let failed = false
    stubTablesApi(FLOOR, {
      'GET /api/v1/tables': () => {
        if (failed) return json({ zones: FLOOR })()
        failed = true
        return fail()
      },
    })
    const user = open()
    await user.click(await button('Reintentar'))
    expect(await button('Cambiar e imprimir el QR de la mesa 4')).toBeDefined()
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTablesApi(FLOOR, { 'GET /api/v1/tables': json({}, 401) })
    open()
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('offers nothing when the tables are refused', async () => {
    stubTablesApi(FLOOR, { 'GET /api/v1/tables': json({}, 403) })
    open()
    expect(await screen.findByText(/permiso/)).toBeDefined()
    expect(screen.queryByRole('button', { name: /^(Crear|Cambiar) e imprimir/ })).toBeNull()
  })

  it('shows Sin acceso without settings.manage', async () => {
    stubTablesApi()
    openPage(<TablesPage />, ['orders.view', 'hours.manage'])
    expect(await screen.findByRole('heading', { name: 'Sin acceso' })).toBeDefined()
    expect(screen.queryByRole('button', { name: /^(Crear|Cambiar) e imprimir/ })).toBeNull()
  })
})

describe('a new code for one table', () => {
  it('warns that the printed code stops working before it asks for a new one', async () => {
    const fetcher = stubTablesApi()
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    expect(screen.getByRole('dialog', { name: '¿Cambiar el QR de la mesa 4?' })).toBeDefined()
    expect(dialog().textContent).toContain(
      'El código impreso actual deja de funcionar al momento. Un código perdido no se puede volver a ver, así que se crea otro y se abre la impresión. Pega el nuevo en la mesa.',
    )
    expect(dialog().contains(document.activeElement)).toBe(true)
    expect(askedFor(fetcher)).toEqual([])
  })

  it.each(['Cancelar', 'Escape'])('creates nothing on %s and gives the focus back', async (way) => {
    const fetcher = stubTablesApi()
    const user = open()
    const opener = await button('Cambiar e imprimir el QR de la mesa 4')
    await user.click(opener)
    if (way === 'Escape') await user.keyboard('{Escape}')
    else await user.click(within(dialog()).getByRole('button', { name: way }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(opener)
    expect(askedFor(fetcher)).toEqual([])
  })

  it('keeps Tab inside the dialog', async () => {
    stubTablesApi()
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    for (let presses = 0; presses < 4; presses += 1) {
      await user.tab()
      expect(dialog().contains(document.activeElement)).toBe(true)
    }
  })

  it('shows the new code of that table only', async () => {
    const fetcher = stubTablesApi()
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    await user.click(within(dialog()).getByRole('button', { name: 'Cambiar e imprimir' }))
    expect((await image('4')).outerHTML).toContain('<svg')
    expect(drawn()).toEqual(['4'])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(askedFor(fetcher)).toEqual(['4'])
  })

  it('names the button of a table with what it does', async () => {
    stubTablesApi()
    open()
    expect((await button('Cambiar e imprimir el QR de la mesa 4')).textContent).toBe(
      'Cambiar e imprimir QR',
    )
  })

  it('prints the new code once by itself, and again when asked', async () => {
    stubTablesApi()
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    expect(printed).toEqual([])
    await user.click(confirm())
    await waitFor(() => expect(printed).toEqual([['4']]))
    await settle()
    expect(printed).toEqual([['4']])
    await user.click(await button('Imprimir'))
    expect(printed).toEqual([['4'], ['4']])
  })

  it('prints only the code of the second table when it is replaced later', async () => {
    stubTablesApi()
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    await user.click(confirm())
    await waitFor(() => expect(printed).toEqual([['4']]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(await button('Cambiar e imprimir el QR de la mesa 5'))
    await user.click(confirm())
    await waitFor(() => expect(printed).toEqual([['4'], ['5']]))
    await settle()
    expect(printed).toEqual([['4'], ['5']])
  })

  it('sends one request for two quick presses', async () => {
    let release: (answer: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => (release = resolve))
    const fetcher = stubTablesApi(FLOOR, { [QR_4]: () => pending })
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    const create = confirm()
    fireEvent.click(create)
    fireEvent.click(create)
    await waitFor(() => expect(askedFor(fetcher)).toEqual(['4']))
    release(json(qrFor('4'), 201)())
    await image('4')
    expect(askedFor(fetcher)).toEqual(['4'])
  })

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('down')), 'No pudimos conectar'],
    ['the service is down', json({}, 503), 'El servidor no ha podido responder'],
    ['it is refused', json({}, 403), 'No tienes permiso'],
    ['the answer is wrong', json({ token: 4 }, 201), 'no es válida'],
  ])('says so, draws no code and prints nothing when %s', async (_case, answer, words) => {
    stubTablesApi(FLOOR, { [QR_4]: answer })
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    await user.click(confirm())
    expect((await screen.findByRole('alert')).textContent).toContain(words)
    expect(drawn()).toEqual([])
    await settle()
    expect(printed).toEqual([])
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTablesApi(FLOOR, { [QR_4]: json({}, 401) })
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    await user.click(confirm())
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('keeps the token out of the page address, the links and the storage', async () => {
    stubTablesApi()
    const push = vi.spyOn(window.history, 'pushState')
    const replace = vi.spyOn(window.history, 'replaceState')
    const user = open()
    await user.click(await button('Cambiar e imprimir el QR de la mesa 4'))
    await user.click(confirm())
    await image('4')
    const kept = JSON.stringify([
      window.location.href,
      push.mock.calls,
      replace.mock.calls,
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      [...document.querySelectorAll('a')].map((link) => link.href),
    ])
    expect(kept).not.toContain(tokenFor('4'))
    push.mockRestore()
    replace.mockRestore()
  })
})

describe('the sheet for every table', () => {
  it('asks once, and creates nothing when it is cancelled', async () => {
    const fetcher = stubTablesApi()
    const user = open()
    await user.click(await button(SHEET))
    expect(
      screen.getByRole('dialog', { name: '¿Crear códigos nuevos para las 8 mesas?' }),
    ).toBeDefined()
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(askedFor(fetcher)).toEqual([])
  })

  it('creates every code in order, prints the sheet once and can print it again', async () => {
    const fetcher = stubTablesApi()
    const user = open()
    await user.click(await button(SHEET))
    await user.click(within(dialog()).getByRole('button', { name: 'Crear e imprimir' }))
    const all = ['1', '2', '3', '4', '5', '6', '7', '8']
    await waitFor(() => expect(printed).toEqual([all]))
    await settle()
    expect(printed).toEqual([all])
    await user.click(await button('Imprimir'))
    expect(askedFor(fetcher)).toEqual(all)
    expect(drawn()).toEqual(all)
    expect(printed).toEqual([all, all])
  })

  it('waits for one code before it asks for the next', async () => {
    let release: (answer: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => (release = resolve))
    const fetcher = stubTablesApi(PARTLY_USED, {
      'POST /api/v1/tables/table-1/qr': () => pending,
    })
    const user = open()
    await user.click(await button(SHEET))
    const create = confirm()
    fireEvent.click(create)
    fireEvent.click(create)
    await waitFor(() => expect(askedFor(fetcher)).toEqual(['1']))
    expect(screen.queryByRole('button', { name: 'Imprimir' })).toBeNull()
    expect(printed).toEqual([])
    release(json(qrFor('1'), 201)())
    await button('Imprimir')
    expect(askedFor(fetcher)).toEqual(['1', '3'])
    await waitFor(() => expect(printed).toEqual([['1', '3']]))
  })

  it('leaves out the tables that are not in use', async () => {
    const fetcher = stubTablesApi(PARTLY_USED)
    const user = open()
    await user.click(await button(SHEET))
    expect(
      screen.getByRole('dialog', { name: '¿Crear códigos nuevos para las 2 mesas?' }),
    ).toBeDefined()
    await user.click(confirm())
    await button('Imprimir')
    expect(askedFor(fetcher)).toEqual(['1', '3'])
    expect(drawn()).toEqual(['1', '3'])
  })

  it('stops at a failure, keeps the codes already made and names the table', async () => {
    const fetcher = stubTablesApi(FLOOR, { 'POST /api/v1/tables/table-3/qr': json({}, 503) })
    const user = open()
    await user.click(await button(SHEET))
    await user.click(confirm())
    expect((await screen.findByRole('alert')).textContent).toMatch(/mesa 3\b/)
    expect(drawn()).toEqual(['1', '2'])
    expect(screen.getByRole('button', { name: 'Imprimir' })).toBeDefined()
    expect(askedFor(fetcher)).toEqual(['1', '2', '3'])
    await settle()
    expect(printed).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Imprimir' }))
    expect(printed).toEqual([['1', '2']])
  })
})
