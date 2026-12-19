import { vi } from 'vitest'
import { json } from './bar-api'

const day = (business_date: string, app: number, bar: number, whatsapp: number | null) => ({
  business_date,
  app,
  bar_and_table: bar,
  total: app + bar,
  whatsapp,
})

export const SUMMARY = {
  from: '2026-11-15',
  to: '2026-11-21',
  orders: 251,
  cancelled: 6,
  revenue_cents: 320860,
  average_ticket_cents: 1278,
  on_time_pct: 92,
}

export const PREVIOUS_SUMMARY = {
  ...SUMMARY,
  from: '2026-11-08',
  to: '2026-11-14',
  orders: 224,
  cancelled: 4,
  revenue_cents: 294310,
  average_ticket_cents: 1310,
  on_time_pct: 89,
}

export const DAYS = {
  from: '2026-11-15',
  to: '2026-11-21',
  days: [
    day('2026-11-15', 30, 20, 4),
    day('2026-11-16', 10, 5, null),
    day('2026-11-17', 0, 0, null),
  ],
}

export const PREVIOUS_DAYS = {
  from: '2026-11-08',
  to: '2026-11-14',
  days: [day('2026-11-08', 20, 20, null)],
}

const hours = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  orders: hour === 21 ? 50 : hour === 20 ? 30 : hour === 13 ? 10 : 0,
  late: hour === 21 ? 11 : hour === 20 ? 8 : 0,
}))

export const HOURS = { from: '2026-11-15', to: '2026-11-21', hours }

export const PRODUCTS = {
  from: '2026-11-15',
  to: '2026-11-21',
  products: [
    { variant_id: 'v1', name: 'Estrella Galicia 1906', qty: 204 },
    { variant_id: 'v2', name: 'Pulpo á feira', qty: 96 },
  ],
}

type Answer = () => Response | Promise<Response>

/** Answers the report routes by URL for the 15–21 nov period. Returns the fetch mock. */
export function stubInformesApi(overrides: Record<string, Answer> = {}) {
  const current = 'from=2026-11-15&to=2026-11-21'
  const before = 'from=2026-11-08&to=2026-11-14'
  const answers: Record<string, Answer> = {
    [`/api/v1/reports/summary?${current}`]: json(SUMMARY),
    [`/api/v1/reports/summary?${before}`]: json(PREVIOUS_SUMMARY),
    [`/api/v1/reports/orders-by-day?${current}`]: json(DAYS),
    [`/api/v1/reports/orders-by-day?${before}`]: json(PREVIOUS_DAYS),
    [`/api/v1/reports/peak-hours?${current}`]: json(HOURS),
    [`/api/v1/reports/top-products?${current}`]: json(PRODUCTS),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string) => {
    const answer = answers[url]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
