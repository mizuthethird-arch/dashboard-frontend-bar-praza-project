import { vi } from 'vitest'
import { json } from './bar-api'

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString()

export const ACCESS_REQUEST = {
  id: 'r1',
  kind: 'access',
  status: 'pending',
  customer_name: 'Lucía',
  requested_at: inDays(-10),
  due_at: inDays(20),
  resolved_at: null,
  note: null,
}

export const ERASURE_REQUEST = {
  ...ACCESS_REQUEST,
  id: 'r2',
  kind: 'erasure',
  status: 'waiting',
  customer_name: null,
  due_at: inDays(5),
}

export const OVERDUE_REQUEST = { ...ACCESS_REQUEST, id: 'r9', due_at: inDays(-10) }

export const DONE_REQUEST = {
  ...ACCESS_REQUEST,
  id: 'r3',
  status: 'done',
  resolved_at: '2026-12-02T10:00:00.000Z',
}

type Answer = () => Response | Promise<Response>

/** Answers the data request routes by "METHOD url". Returns the fetch mock so a test can read the calls. */
export function stubDataRequestsApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/customers': json({ items: [], next_cursor: null }),
    'GET /api/v1/data-requests': json({
      requests: [ACCESS_REQUEST, ERASURE_REQUEST, DONE_REQUEST],
    }),
    'PATCH /api/v1/data-requests/r1': json({ ...ACCESS_REQUEST, status: 'done' }),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
