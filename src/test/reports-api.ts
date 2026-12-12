import { vi } from 'vitest'
import { json } from './bar-api'

const day = (business_date: string, app: number, whatsapp: number | null) => ({
  business_date,
  app,
  bar_and_table: 1,
  total: app + 1,
  whatsapp,
})

export const WEEK = {
  from: '2026-12-03',
  to: '2026-12-09',
  days: [
    day('2026-12-03', 10, 1),
    day('2026-12-04', 11, 2),
    day('2026-12-05', 12, null),
    day('2026-12-06', 13, 3),
    day('2026-12-07', 14, 0),
    day('2026-12-08', 36, 4),
    day('2026-12-09', 25, null),
  ],
}

export const WEEK_URL = '/api/v1/reports/orders-by-day?from=2026-12-03&to=2026-12-09'
export const TALLY_URL = '/api/v1/reports/channel-tallies'

type Answer = (init?: RequestInit) => Response | Promise<Response>

/** Answers the report routes by URL. Returns the fetch mock so a test can read what was sent. */
export function stubReportsApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    [WEEK_URL]: json(WEEK),
    [TALLY_URL]: (init) => new Response(String(init?.body), { status: 200 }),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[url]
    return answer ? answer(init) : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
