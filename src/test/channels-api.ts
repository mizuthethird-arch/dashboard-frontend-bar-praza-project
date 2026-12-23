import { vi } from 'vitest'
import { json } from './bar-api'

export { json }

export const GLOVO = {
  id: 'glovo',
  status: 'connected',
  accepting: true,
  store_id: 'praza-1',
  commission_pct: 30,
  markup_pct: 12.5,
  menu_synced_at: '2026-12-20T10:00:00.000Z',
  last_error: null,
}
export const UBER = { ...GLOVO, id: 'uber_eats', accepting: false, last_error: 'timeout' }
export const JUST_EAT = {
  ...GLOVO,
  id: 'just_eat',
  status: 'disconnected',
  store_id: null,
  commission_pct: null,
  markup_pct: null,
  menu_synced_at: null,
}

export const EXTERNAL = {
  id: 'e1',
  provider: 'glovo',
  external_order_id: 'GLV-1',
  order_id: 'o1',
  order_number: '58',
  total_cents: 2450,
  status: 'accepted',
  reason: null,
  received_at: '2026-12-20T20:00:00.000Z',
}

export const THREAD = {
  id: 't1',
  phone_hint: '42',
  last_message: '¿Está listo?',
  last_message_at: '2026-12-20T20:05:00.000Z',
  order_id: 'o1',
  order_number: '58',
  status: 'open',
}

export const KEY = {
  id: 'k1',
  name: 'Gestoría',
  prefix: 'bp_live_0a1b2c3d',
  scopes: ['orders.read'],
  created_at: '2026-12-01T10:00:00.000Z',
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
}

export const WEBHOOK = {
  id: 'w1',
  url: 'https://erp.example.com/hook',
  events: ['order.*'],
  status: 'active',
  last_status_code: 200,
  last_delivery_at: '2026-12-20T20:00:00.000Z',
  created_at: '2026-12-01T10:00:00.000Z',
}

export const DELIVERY = {
  id: 'd1',
  subscription_id: 'w1',
  url: WEBHOOK.url,
  event_type: 'order.created',
  attempt: 5,
  status: 'failed',
  status_code: 500,
  created_at: '2026-12-20T20:00:00.000Z',
}

type Answer = () => Response | Promise<Response>

export const list = (...items: unknown[]) => json({ items })
export const empty: Answer = () => new Response(null, { status: 204 })
export const refusal =
  (status: number, code: string): Answer =>
  () =>
    new Response(JSON.stringify({ error: { code, message: code } }), { status })

/** Answers by "METHOD path" under /api/v1. Returns the fetch mock so a test can read what was sent. */
export function stubChannelsApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /feature-flags': list(),
    'GET /channels': list(GLOVO, UBER, JUST_EAT),
    'GET /external-orders': list(EXTERNAL),
    'GET /whatsapp/threads': list(THREAD),
    'GET /api-keys': list(KEY),
    'GET /webhook-subscriptions': list(WEBHOOK),
    'GET /webhook-deliveries': list(DELIVERY),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url.replace('/api/v1', '')}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

/** The bodies sent with a method, in order. */
export const sentWith = (fetcher: ReturnType<typeof stubChannelsApi>, method: string) =>
  fetcher.mock.calls
    .filter(([, init]) => init?.method === method)
    .map(([url, init]) => ({
      path: url.replace('/api/v1', ''),
      body: init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined,
    }))
