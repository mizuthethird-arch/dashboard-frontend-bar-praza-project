// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../../shared/api/errors'
import { onSessionExpired, sessionConfirmed } from '../../../shared/api/session-expired'
import {
  CLOCK_IN,
  CLOCK_OUT,
  CORRECTED,
  DECEMBER,
  entry,
  json,
  LIST,
  listsAsked,
  OPEN,
  PEOPLE,
  refusal,
  sentTo,
  stubTimeclockApi,
} from '../../../test/timeclock-api'
import { clock, correct, exportUrl, loadEntries } from './timeclock-api'

const ENTRY_1 = 'PATCH /api/v1/timeclock/entries/entry-1'
const REASON = 'Olvidó fichar la salida'

const expired = vi.fn()
let stopListening = () => {}

beforeEach(() => {
  sessionConfirmed()
  stopListening = onSessionExpired(expired)
})

afterEach(() => {
  stopListening()
  expired.mockReset()
  vi.unstubAllGlobals()
  document.cookie = 'bp_csrf=; max-age=0'
})

const down = () => Promise.reject(new TypeError('down'))

const FAILURES = [
  [401, 'unauthorized'],
  [403, 'forbidden'],
  [404, 'server'],
  [429, 'rate-limited'],
  [503, 'server'],
] as const

describe('loadEntries', () => {
  it('asks for the month and answers its entries and people', async () => {
    const fetcher = stubTimeclockApi()

    expect(await loadEntries('2026-12')).toEqual({ items: DECEMBER, people: PEOPLE })
    expect(listsAsked(fetcher)).toEqual([{ month: '2026-12' }])
  })

  it('asks for one person only when it is given one', async () => {
    const fetcher = stubTimeclockApi()

    expect((await loadEntries('2026-12', 'staff-brais')).items).toEqual([OPEN])
    expect(listsAsked(fetcher)).toEqual([{ month: '2026-12', staff_id: 'staff-brais' }])
  })

  it.each(Object.keys(OPEN))('refuses an entry without %s', async (key) => {
    stubTimeclockApi([], {
      [LIST]: json({ items: [{ ...OPEN, [key]: undefined }], people: [] }),
    })

    await expect(loadEntries('2026-12')).rejects.toEqual(new ApiError('contract'))
  })

  it.each([
    ['an unknown method', json({ items: [{ ...OPEN, method: 'fax' }], people: [] })],
    ['a number as clock-out', json({ items: [{ ...OPEN, clock_out_at: 5 }], people: [] })],
    ['no people', json({ items: [] })],
    ['a person without a name', json({ items: [], people: [{ id: 'staff-1' }] })],
    ['no items', json({ people: [] })],
    ['null', json(null)],
    ['broken JSON', () => new Response('{')],
  ])('refuses %s', async (_case, answer) => {
    stubTimeclockApi([], { [LIST]: answer })

    await expect(loadEntries('2026-12')).rejects.toEqual(new ApiError('contract'))
  })

  it.each(FAILURES)('turns a %i into a %s error', async (status, kind) => {
    stubTimeclockApi([], { [LIST]: json({}, status) })

    await expect(loadEntries('2026-12')).rejects.toEqual(new ApiError(kind))
  })

  it('turns a dropped connection into a network error', async () => {
    stubTimeclockApi([], { [LIST]: down })

    await expect(loadEntries('2026-12')).rejects.toEqual(new ApiError('network'))
  })
})

describe('clock', () => {
  it.each([
    ['clock-in', CLOCK_IN, 201],
    ['clock-out', CLOCK_OUT, 200],
  ] as const)('sends the PIN of a %s with the CSRF token', async (kind, key, status) => {
    const fetcher = stubTimeclockApi([], { [key]: json(OPEN, status) })

    expect(await clock(kind, { pin: '4321' })).toEqual({ ok: true, entry: OPEN })
    expect(sentTo(fetcher, key)).toEqual([{ pin: '4321' }])
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ 'X-CSRF-Token': 'test' })
  })

  it('never puts the PIN in the address', async () => {
    const fetcher = stubTimeclockApi([], { [CLOCK_IN]: json(OPEN, 201) })

    await clock('clock-in', { pin: '4321' })

    expect(fetcher.mock.calls.map(([url]) => url).join()).not.toContain('4321')
  })

  it('sends the person and the reason of a punch for somebody else', async () => {
    const fetcher = stubTimeclockApi([], { [CLOCK_IN]: json(OPEN, 201) })
    const body = { staff_id: 'staff-brais', reason: 'Tablet sin batería' }

    await clock('clock-in', body)

    expect(sentTo(fetcher, CLOCK_IN)).toEqual([body])
  })

  it.each([
    [{ attempts_left: 4 }, 4],
    [{ attempts_left: 1 }, 1],
    [{}, 0],
    [{ attempts_left: 'many' }, 0],
  ])('reads a wrong PIN with %j and keeps the session', async (details, attemptsLeft) => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(401, 'wrong_pin', details) })

    expect(await clock('clock-in', { pin: '1111' })).toEqual({
      ok: false,
      kind: 'wrong',
      attemptsLeft,
    })
    expect(expired).not.toHaveBeenCalled()
  })

  it.each([
    ['another code', refusal(401, 'unauthorized')],
    ['no body', () => new Response(null, { status: 401 })],
    ['a body without an error', json({ code: 'wrong_pin' }, 401)],
  ])('ends the session on a 401 with %s', async (_case, answer) => {
    stubTimeclockApi([], { [CLOCK_IN]: answer })

    await expect(clock('clock-in', { pin: '4321' })).rejects.toEqual(new ApiError('unauthorized'))
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it.each([
    [{ locked_until: '2026-12-22T19:15:00.000Z' }, new Date('2026-12-22T19:15:00.000Z')],
    [{ locked_until: 'soon' }, null],
    [{}, null],
  ])('reads a locked PIN with %j', async (details, lockedUntil) => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(423, 'locked', details) })

    expect(await clock('clock-in', { pin: '4321' })).toEqual({
      ok: false,
      kind: 'locked',
      lockedUntil,
    })
  })

  it.each([
    ['pin_not_set', 'no-pin'],
    ['already_clocked_in', 'conflict'],
    ['not_clocked_in', 'conflict'],
  ])('reads the 409 %s as %s', async (code, kind) => {
    stubTimeclockApi([], { [CLOCK_IN]: refusal(409, code) })

    expect(await clock('clock-in', { pin: '4321' })).toEqual({ ok: false, kind })
  })

  it.each(FAILURES)('turns a %i into a %s error', async (status, kind) => {
    stubTimeclockApi([], { [CLOCK_OUT]: json({}, status) })

    await expect(clock('clock-out', { pin: '4321' })).rejects.toEqual(new ApiError(kind))
  })

  it('turns a dropped connection into a network error', async () => {
    stubTimeclockApi([], { [CLOCK_OUT]: down })

    await expect(clock('clock-out', { pin: '4321' })).rejects.toEqual(new ApiError('network'))
  })

  it('refuses an answer that is not an entry', async () => {
    stubTimeclockApi([], { [CLOCK_IN]: json({ id: 'entry-1' }, 201) })

    await expect(clock('clock-in', { pin: '4321' })).rejects.toEqual(new ApiError('contract'))
  })
})

describe('correct', () => {
  const body = { clock_out_at: '2026-12-20T22:40:00.000Z', reason: REASON }

  it('sends the correction with the CSRF token and answers the new entry', async () => {
    const fetcher = stubTimeclockApi([], { [ENTRY_1]: json(CORRECTED) })

    expect(await correct('entry-1', body)).toEqual(CORRECTED)
    expect(sentTo(fetcher, ENTRY_1)).toEqual([body])
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ 'X-CSRF-Token': 'test' })
  })

  it('escapes the entry id in the address', async () => {
    const path = '/api/v1/timeclock/entries/..%2Fvenue%3Fx'
    const fetcher = stubTimeclockApi([], { [`PATCH ${path}`]: json(entry()) })

    await correct('../venue?x', body)

    expect(fetcher.mock.calls[0][0]).toBe(path)
  })

  it.each(FAILURES)('turns a %i into a %s error', async (status, kind) => {
    stubTimeclockApi([], { [ENTRY_1]: json({}, status) })

    await expect(correct('entry-1', body)).rejects.toEqual(new ApiError(kind))
  })

  it('refuses an answer that is not an entry', async () => {
    stubTimeclockApi([], { [ENTRY_1]: json({}) })

    await expect(correct('entry-1', body)).rejects.toEqual(new ApiError('contract'))
  })
})

describe('exportUrl', () => {
  const read = (url: string) => {
    const { pathname, searchParams } = new URL(url, 'https://bp.localhost')
    return { pathname, query: Object.fromEntries(searchParams) }
  }

  it.each(['csv', 'pdf'] as const)('addresses the %s of a month for everyone', (format) => {
    expect(read(exportUrl('2026-12', format))).toEqual({
      pathname: '/api/v1/timeclock/entries',
      query: { month: '2026-12', format },
    })
  })

  it('addresses one person, with the id escaped', () => {
    expect(read(exportUrl('2026-12', 'csv', 'a&month=2020-01')).query).toEqual({
      month: '2026-12',
      format: 'csv',
      staff_id: 'a&month=2020-01',
    })
  })
})
