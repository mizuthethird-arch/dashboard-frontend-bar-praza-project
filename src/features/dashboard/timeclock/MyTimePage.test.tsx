// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'
import {
  CLOCK_IN,
  CLOCK_OUT,
  json,
  LIST,
  listsAsked,
  MY_ID,
  myEntry,
  NOW,
  OPEN,
  refusal,
  sentTo,
  stubTimeclockApi,
  type Answer,
} from '../../../test/timeclock-api'
import { PIN_NEW_ROUTE } from '../../auth/routes'
import { MyTimePage } from './MyTimePage'

const PIN = '4321'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

const open = () => openPage(<MyTimePage />, ['timeclock.self'])
const button = (name: string) => screen.findByRole('button', { name })
const dialog = () => screen.getByRole('dialog')
const pinField = () => within(dialog()).getByLabelText<HTMLInputElement>('PIN')
const inDialog = (name: string) => within(dialog()).getByRole('button', { name })
const dialogGone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

/** Opens the PIN dialog of "Fichar entrada" and sends the PIN. */
async function clockIn(pin = PIN) {
  const user = open()
  await user.click(await button('Fichar entrada'))
  await user.type(pinField(), pin)
  await user.click(inDialog('Fichar entrada'))
  return user
}

describe('my working time', () => {
  it('shows since when I am clocked in', async () => {
    stubTimeclockApi([myEntry({ clock_in_at: '2026-12-22T11:02:00.000Z' })])
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Mi jornada' })).toBeDefined()
    expect(await screen.findByText('Fichada desde 12:02')).toBeDefined()
    expect(await button('Fichar salida')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Fichar entrada' })).toBeNull()
  })

  it('shows that I am not clocked in', async () => {
    stubTimeclockApi([])
    open()
    expect(await screen.findByText('Sin fichar')).toBeDefined()
    expect(await button('Fichar entrada')).toBeDefined()
    expect(screen.queryByRole('button', { name: 'Fichar salida' })).toBeNull()
  })

  it('does not take a superseded entry for an open one', async () => {
    stubTimeclockApi([myEntry({ superseded: true })])
    open()
    expect(await screen.findByText('Sin fichar')).toBeDefined()
  })

  it('still sees an entry opened last month', async () => {
    vi.setSystemTime('2026-12-01T00:30:00Z')
    stubTimeclockApi([myEntry({ clock_in_at: '2026-11-30T21:15:00.000Z' })])
    open()
    expect(await screen.findByText('Fichada desde 22:15')).toBeDefined()
  })

  it('asks for this month in Madrid and the one before, across the new year', async () => {
    vi.setSystemTime('2026-12-31T23:30:00Z')
    const fetcher = stubTimeclockApi([])
    open()
    await screen.findByText('Sin fichar')
    const months = new Set(listsAsked(fetcher).map(({ month }) => month))
    expect([...months].sort()).toEqual(['2026-12', '2027-01'])
  })

  it('always asks for my own entries, also with schedule.manage', async () => {
    const fetcher = stubTimeclockApi([OPEN])
    openPage(<MyTimePage />, ['timeclock.self', 'schedule.manage'])
    expect(await screen.findByText('Sin fichar')).toBeDefined()
    const people = new Set(listsAsked(fetcher).map((query) => query.staff_id))
    expect([...people]).toEqual([MY_ID])
    expect(screen.queryByText('Brais Otero')).toBeNull()
  })

  it('lists my last entries of both months', async () => {
    stubTimeclockApi([
      myEntry({
        id: 'a',
        clock_in_at: '2026-12-21T18:55:00.000Z',
        clock_out_at: '2026-12-21T23:12:00.000Z',
      }),
      myEntry({
        id: 'b',
        clock_in_at: '2026-11-20T11:00:00.000Z',
        clock_out_at: '2026-11-20T15:15:00.000Z',
      }),
    ])
    open()
    const last = await screen.findByRole('region', { name: 'Últimos registros' })
    await waitFor(() => expect(last.textContent).toContain('lun 21 dic'))
    for (const words of ['19:55', '00:12', '4 h 17 min', 'vie 20 nov', '12:00', '16:15']) {
      expect(last.textContent).toContain(words)
    }
    expect(last.textContent?.indexOf('21 dic')).toBeLessThan(
      Number(last.textContent?.indexOf('20 nov')),
    )
  })

  it('can be loaded again when it fails', async () => {
    const overrides: Record<string, Answer> = { [LIST]: json({}, 503) }
    stubTimeclockApi([], overrides)
    const user = open()
    const retry = await button('Reintentar')
    expect(screen.queryByRole('button', { name: /^Fichar/ })).toBeNull()
    delete overrides[LIST]
    await user.click(retry)
    expect(await screen.findByText('Sin fichar')).toBeDefined()
  })

  it('goes to sign-in when the session has ended', async () => {
    stubTimeclockApi([], { [LIST]: json({}, 401) })
    open()
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it('shows Sin acceso without timeclock.self', async () => {
    stubTimeclockApi([])
    openPage(<MyTimePage />, ['schedule.manage'])
    expect(await screen.findByRole('heading', { name: 'Sin acceso' })).toBeDefined()
    expect(screen.queryByRole('button', { name: /^Fichar/ })).toBeNull()
  })
})

describe('the PIN dialog', () => {
  it('hides the PIN and asks for digits', async () => {
    stubTimeclockApi([])
    const user = open()
    await user.click(await button('Fichar entrada'))
    expect(pinField().type).toBe('password')
    expect(pinField().inputMode).toBe('numeric')
    expect(dialog().contains(document.activeElement)).toBe(true)
  })

  it('clocks in with the right PIN and shows it', async () => {
    const entries: ReturnType<typeof myEntry>[] = []
    const fetcher = stubTimeclockApi(entries, {
      [CLOCK_IN]: () => {
        entries.push(myEntry({ clock_in_at: NOW.toISOString() }))
        return json(entries[0], 201)()
      },
    })
    await clockIn()
    expect(await screen.findByText('Fichada desde 20:00')).toBeDefined()
    await dialogGone()
    expect(sentTo(fetcher, CLOCK_IN)).toEqual([{ pin: PIN }])
  })

  it('clocks out with the right PIN and shows it', async () => {
    const entries = [myEntry()]
    const fetcher = stubTimeclockApi(entries, {
      [CLOCK_OUT]: () => {
        entries[0] = myEntry({ clock_out_at: NOW.toISOString() })
        return json(entries[0])()
      },
    })
    const user = open()
    await user.click(await button('Fichar salida'))
    await user.type(pinField(), PIN)
    await user.click(inDialog('Fichar salida'))
    expect(await screen.findByText('Sin fichar')).toBeDefined()
    expect(sentTo(fetcher, CLOCK_OUT)).toEqual([{ pin: PIN }])
  })

  it.each(['12', 'abcd', '123456789'])('never sends "%s" as a PIN', async (typed) => {
    const fetcher = stubTimeclockApi([])
    const user = open()
    await user.click(await button('Fichar entrada'))
    fireEvent.change(pinField(), { target: { value: typed } })
    await user.click(inDialog('Fichar entrada'))
    expect(dialog()).toBeDefined()
    expect(sentTo(fetcher, CLOCK_IN)).toEqual([])
  })

  it.each([
    [4, 'PIN incorrecto. Te quedan 4 intentos.'],
    [1, 'PIN incorrecto. Te queda 1 intento.'],
  ])('says how many tries are left: %i', async (left, words) => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(401, 'wrong_pin', { attempts_left: left }) })
    await clockIn()
    expect((await within(dialog()).findByRole('alert')).textContent).toBe(words)
    expect(screen.queryByText('Login page')).toBeNull()
  })

  it('says until when the PIN is locked, in Madrid time', async () => {
    const lockedUntil = { locked_until: '2026-12-22T19:15:00.000Z' }
    stubTimeclockApi([], { [CLOCK_IN]: refusal(423, 'locked', lockedUntil) })
    await clockIn()
    expect((await within(dialog()).findByRole('alert')).textContent).toContain('20:15')
  })

  it('still says the PIN is locked when no time comes with it', async () => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(423, 'locked') })
    await clockIn()
    const { textContent } = await within(dialog()).findByRole('alert')
    expect(textContent).toMatch(/bloquead/i)
    expect(textContent).not.toMatch(/invalid|null/i)
  })

  it('links to the page that creates a PIN when there is none', async () => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(409, 'pin_not_set') })
    await clockIn()
    const link = await within(dialog()).findByRole('link', { name: /PIN/ })
    expect(link.getAttribute('href')).toBe(PIN_NEW_ROUTE)
  })

  it('loads again when I was already clocked in on another device', async () => {
    const entries: ReturnType<typeof myEntry>[] = []
    stubTimeclockApi(entries, {
      [CLOCK_IN]: () => {
        entries.push(myEntry({ clock_in_at: '2026-12-22T17:30:00.000Z' }))
        return refusal(409, 'already_clocked_in')()
      },
    })
    await clockIn()
    expect(await screen.findByText('Fichada desde 18:30')).toBeDefined()
    expect(await button('Fichar salida')).toBeDefined()
  })

  it.each([
    ['the service is down', refusal(503, 'identity_unavailable'), /int[eé]ntalo/i],
    ['the network fails', () => Promise.reject(new TypeError('down')), /conectar/],
  ])('can be tried again when %s', async (_case, fail, words) => {
    const overrides: Record<string, Answer> = { [CLOCK_IN]: fail }
    const fetcher = stubTimeclockApi([], overrides)
    const user = await clockIn()
    expect((await within(dialog()).findByRole('alert')).textContent).toMatch(words)
    overrides[CLOCK_IN] = json(myEntry(), 201)
    await user.type(pinField(), PIN)
    await user.click(inDialog('Fichar entrada'))
    await dialogGone()
    expect(sentTo(fetcher, CLOCK_IN)).toEqual([{ pin: PIN }, { pin: PIN }])
  })

  it('goes to sign-in on any other 401', async () => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(401, 'unauthorized') })
    await clockIn()
    expect(await screen.findByText('Login page')).toBeDefined()
  })

  it.each([
    ['a wrong PIN', refusal(401, 'wrong_pin', { attempts_left: 4 })],
    ['a locked PIN', refusal(423, 'locked', { locked_until: '2026-12-22T19:15:00.000Z' })],
    ['a service that is down', refusal(503, 'identity_unavailable')],
  ])('empties the field after %s and stores the PIN nowhere', async (_case, answer) => {
    stubTimeclockApi([], { [CLOCK_IN]: answer })
    await clockIn()
    await within(dialog()).findByRole('alert')
    expect(pinField().value).toBe('')
    const kept = JSON.stringify([
      window.location.href,
      document.cookie,
      { ...localStorage },
      { ...sessionStorage },
    ])
    expect(kept).not.toContain(PIN)
    expect(document.body.innerHTML).not.toContain(PIN)
  })

  it('forgets a PIN that was typed and cancelled', async () => {
    stubTimeclockApi([])
    const user = open()
    await user.click(await button('Fichar entrada'))
    await user.type(pinField(), PIN)
    await user.click(inDialog('Cancelar'))
    await dialogGone()
    await user.click(await button('Fichar entrada'))
    expect(pinField().value).toBe('')
  })

  it('sends one request for two quick presses', async () => {
    let release: (answer: Response) => void = () => {}
    const pending = new Promise<Response>((resolve) => (release = resolve))
    const fetcher = stubTimeclockApi([], { [CLOCK_IN]: () => pending })
    const user = open()
    await user.click(await button('Fichar entrada'))
    await user.type(pinField(), PIN)
    const send = inDialog('Fichar entrada')
    fireEvent.click(send)
    fireEvent.click(send)
    await waitFor(() => expect(sentTo(fetcher, CLOCK_IN)).toHaveLength(1))
    release(json(myEntry(), 201)())
    await dialogGone()
    expect(sentTo(fetcher, CLOCK_IN)).toHaveLength(1)
  })

  it.each(['Cancelar', 'Escape'])('sends nothing on %s and gives the focus back', async (way) => {
    const fetcher = stubTimeclockApi([])
    const user = open()
    const opener = await button('Fichar entrada')
    await user.click(opener)
    await user.type(pinField(), PIN)
    if (way === 'Escape') await user.keyboard('{Escape}')
    else await user.click(inDialog(way))
    await dialogGone()
    expect(document.activeElement).toBe(opener)
    expect(sentTo(fetcher, CLOCK_IN)).toEqual([])
  })

  it('keeps Tab inside', async () => {
    stubTimeclockApi([])
    const user = open()
    await user.click(await button('Fichar entrada'))
    for (let presses = 0; presses < 6; presses += 1) {
      await user.tab()
      expect(dialog().contains(document.activeElement)).toBe(true)
    }
  })
})
