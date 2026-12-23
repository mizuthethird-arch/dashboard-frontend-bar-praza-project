import { vi } from 'vitest'
import type { TimeEntry } from '../features/dashboard/timeclock/timeclock-api'
import { json } from './bar-api'

export { json }

/** 20:00 of Tuesday 22 December 2026 in Madrid. */
export const NOW = new Date('2026-12-22T19:00:00Z')

/** The person the mock staff API signs in. */
export const MY_ID = 'staff-demo'

export const PEOPLE = [
  { id: 'staff-brais', name: 'Brais Otero' },
  { id: 'staff-iago', name: 'Iago Lema' },
  { id: 'staff-sabela', name: 'Sabela Couto' },
  { id: 'staff-antia', name: 'Antía Varela' },
]

export const entry = (over: Partial<TimeEntry> = {}): TimeEntry => ({
  id: 'entry-1',
  staff_id: 'staff-brais',
  staff_name: 'Brais Otero',
  clock_in_at: '2026-12-22T16:48:00.000Z',
  clock_out_at: null,
  device_id: 'device-1',
  method: 'pin',
  edited_by: null,
  edited_by_name: null,
  edit_reason: null,
  corrects_id: null,
  superseded: false,
  ...over,
})

export const myEntry = (over: Partial<TimeEntry> = {}) =>
  entry({ staff_id: MY_ID, staff_name: 'Ana Ruiz', ...over })

export const OPEN = entry()

/** From 18:28 to 00:48 of the next day. */
export const OVERNIGHT = entry({
  id: 'entry-2',
  staff_id: 'staff-iago',
  staff_name: 'Iago Lema',
  clock_in_at: '2026-12-21T17:28:00.000Z',
  clock_out_at: '2026-12-21T23:48:00.000Z',
})

const SABELA = {
  staff_id: 'staff-sabela',
  staff_name: 'Sabela Couto',
  clock_in_at: '2026-12-20T18:00:00.000Z',
}

export const SUPERSEDED = entry({ ...SABELA, id: 'entry-3', superseded: true })

/** The correction of SUPERSEDED: from 19:00 to 23:40. */
export const CORRECTED = entry({
  ...SABELA,
  id: 'entry-4',
  clock_out_at: '2026-12-20T22:40:00.000Z',
  method: 'owner',
  edited_by: MY_ID,
  edited_by_name: 'Ana Ruiz',
  edit_reason: 'Olvidó fichar la salida',
  corrects_id: 'entry-3',
})

/** Open for 25 hours. */
export const FORGOTTEN = entry({
  id: 'entry-5',
  staff_id: 'staff-antia',
  staff_name: 'Antía Varela',
  clock_in_at: '2026-12-21T18:00:00.000Z',
})

export const DECEMBER = [OPEN, OVERNIGHT, FORGOTTEN, CORRECTED, SUPERSEDED]

/** The refusal of a punch, with the details the API puts inside its error. */
export const refusal = (status: number, code: string, details: object = {}) =>
  json({ error: { code, message: 'server words', ...details } }, status)

export type Answer = () => Response | Promise<Response>

const monthInMadrid = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  timeZone: 'Europe/Madrid',
})

/** Answers by "METHOD path" without the query; the list keeps to the month and person asked for. */
export function stubTimeclockApi(
  entries: TimeEntry[] = DECEMBER,
  overrides: Record<string, Answer> = {},
) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const { pathname, searchParams } = new URL(url, 'https://bp.localhost')
    const key = `${init?.method ?? 'GET'} ${pathname}`
    if (overrides[key]) return overrides[key]()
    if (key === 'GET /api/v1/me/rota') return json({ shifts: [], has_calendar: false })()
    if (key === 'GET /api/v1/me/tips') return json({ items: [] })()
    if (key !== LIST) return new Response(null, { status: 404 })
    const person = searchParams.get('staff_id')
    const items = entries.filter(
      (row) =>
        monthInMadrid.format(new Date(row.clock_in_at)) === searchParams.get('month') &&
        (person === null || row.staff_id === person),
    )
    return json({ items, people: PEOPLE })()
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

type Fetcher = ReturnType<typeof stubTimeclockApi>

export const LIST = 'GET /api/v1/timeclock/entries'
export const CLOCK_IN = 'POST /api/v1/timeclock/clock-in'
export const CLOCK_OUT = 'POST /api/v1/timeclock/clock-out'

/** The bodies sent to "METHOD path", in order. */
export const sentTo = (fetcher: Fetcher, key: string) =>
  fetcher.mock.calls
    .filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === key)
    .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, string>)

/** The query of every list asked for, in order. */
export const listsAsked = (fetcher: Fetcher) =>
  fetcher.mock.calls
    .filter(([url, init]) => `${init?.method ?? 'GET'} ${url}`.startsWith(`${LIST}?`))
    .map(([url]) => Object.fromEntries(new URL(url, 'https://bp.localhost').searchParams))
