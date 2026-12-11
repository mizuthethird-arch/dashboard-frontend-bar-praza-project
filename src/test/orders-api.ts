import { vi } from 'vitest'
import { json } from './bar-api'

export const ORDER_ID = 'a1000000-0000-4000-8000-000000000001'

export const ROW = {
  id: ORDER_ID,
  number: '45',
  business_date: '2026-12-11',
  channel: 'app',
  status: 'new',
  customer_name: 'Uxía',
  total_cents: 2450,
  payment_mode: 'at_pickup',
  is_asap: false,
  is_demo: false,
  pickup_at: '2026-12-11T20:30:00.000Z',
  placed_at: '2026-12-11T20:05:00.000Z',
  cancelled_at: null,
  items_count: 3,
  items_summary: '2× Pulpo, 1× Tortilla',
}

export const OTHER = {
  ...ROW,
  id: 'a1000000-0000-4000-8000-000000000002',
  number: '44',
  customer_name: null,
  status: 'collected',
  pickup_at: null,
  items_count: 1,
  items_summary: '1× Caña',
}

export const DETAIL = {
  id: ORDER_ID,
  number: '45',
  status: 'new',
  channel: 'app',
  customer_name: 'Uxía',
  pickup_at: '2026-12-11T20:30:00.000Z',
  placed_at: '2026-12-11T20:05:00.000Z',
  total_cents: 2450,
  items: [
    {
      variant_id: 'v1',
      name: 'Pulpo á feira',
      qty: 2,
      unit_price_cents: 1000,
      line_cents: 2000,
      note: 'sin pimentón',
    },
    {
      variant_id: 'v2',
      name: 'Tortilla',
      qty: 1,
      unit_price_cents: 450,
      line_cents: 450,
      note: null,
    },
  ],
}

export const TIMELINE = {
  data: [
    {
      type: 'order.created',
      from_status: null,
      to_status: 'new',
      actor_kind: 'customer',
      staff_name: null,
      device_name: null,
      at: '2026-12-11T20:05:00.000Z',
    },
    {
      type: 'order.status_changed',
      from_status: 'new',
      to_status: 'preparing',
      actor_kind: 'staff',
      staff_name: 'Iago',
      device_name: 'Tablet barra',
      at: '2026-12-11T20:07:00.000Z',
    },
  ],
}

type Answer = () => Response | Promise<Response>

export const LIST_URL = '/api/v1/orders?period=today&limit=25'

/** Answers the order routes by "METHOD url". Returns the fetch mock so a test can read what was sent. */
export function stubOrdersApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    [`GET ${LIST_URL}`]: json({ data: [ROW, OTHER], next_cursor: 'page2' }),
    [`GET ${LIST_URL}&cursor=page2`]: json({ data: [OTHER], next_cursor: null }),
    [`GET /api/v1/orders/${ORDER_ID}`]: json(DETAIL),
    [`GET /api/v1/orders/${ORDER_ID}/timeline`]: json(TIMELINE),
    [`POST /api/v1/orders/${ORDER_ID}/cancel`]: json({ ...DETAIL, status: 'cancelled' }),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}
