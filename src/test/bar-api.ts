import { vi } from 'vitest'

export const OWNER_ID = '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f'

export const PROFILE = {
  name: 'Bar Praza',
  legal_name: null,
  tax_id: null,
  phone_e164: '+34600111222',
  address_line: 'Praza Maior 1',
  postal_code: '27001',
  city: 'Lugo',
  country: 'ES',
  maps_url: null,
  instagram_url: null,
  facebook_url: null,
  default_locale: 'es' as const,
  timezone: 'Europe/Madrid',
}

export const SETTINGS = {
  pay_at_pickup_enabled: true,
  online_payment_enabled: false,
  console_sound: true,
  auto_soldout_at_zero: false,
  demo_mode: false,
}

export const AUDIT_ENTRY = {
  action: 'venue.info_changed',
  entity: 'venue',
  entity_id: 'venue-1',
  actor_id: OWNER_ID,
  data: { before: '{"city":"Lugo"}', after: '{"city":"Vigo"}' },
  request_id: 'request-1',
  created_at: '2026-12-07T20:14:00.000Z',
}

type Answer = () => Response | Promise<Response>

export const json =
  (body: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(body), { status })

/** Answers by "METHOD path". Returns the fetch mock so a test can read what was sent. */
export function stubBarApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/venue/profile': json(PROFILE),
    'PATCH /api/v1/venue': json(PROFILE),
    'GET /api/v1/venue/settings': json(SETTINGS),
    'PATCH /api/v1/venue/settings': json({ ...SETTINGS, demo_mode: true }),
    'GET /api/v1/venue/audit?limit=100': json({ entries: [AUDIT_ENTRY] }),
    'GET /api/v1/approvals': json({ items: [] }),
    'POST /api/v1/staff/auth/confirm-pin': () =>
      new Response(null, { status: 204, headers: { 'X-Pin-Confirmation': 'proof' } }),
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
