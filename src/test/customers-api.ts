import { vi } from 'vitest'
import { json } from './bar-api'

export const LUCIA = {
  id: 'c1000000-0000-4000-8000-000000000001',
  name: 'Lucía',
  kind: 'account',
  phone_masked: '··· ··· 731',
  email_masked: 'l···@example.test',
  orders_count: 23,
  last_order_at: '2026-12-09T20:05:00.000Z',
}

export const NOA = {
  id: 'c1000000-0000-4000-8000-000000000002',
  name: null,
  kind: 'guest',
  phone_masked: '··· ··· 219',
  email_masked: null,
  orders_count: 3,
  last_order_at: '2026-12-08T19:15:00.000Z',
}

export const LUCIA_DETAIL = {
  ...LUCIA,
  first_order_at: '2026-03-02T12:00:00.000Z',
  usual_items: [
    { variant_id: 'v-croq', name: 'Croquetas de jamón', qty: 14 },
    { variant_id: 'v-tort', name: 'Tortilla', qty: 11 },
  ],
}

type Answer = () => Response | Promise<Response>

/** Answers the customer routes by URL. Returns the fetch mock so a test can read what was asked. */
export function stubCustomersApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    '/api/v1/customers': json({ items: [LUCIA, NOA], next_cursor: 'page2' }),
    '/api/v1/customers?cursor=page2': json({ items: [NOA], next_cursor: null }),
    [`/api/v1/customers/${LUCIA.id}`]: json(LUCIA_DETAIL),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string) => {
    const answer = answers[url]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
