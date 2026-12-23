import { vi } from 'vitest'
import { json } from './bar-api'

export { json }

export const WEEK = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
  weekday,
  is_open: weekday !== 1,
  opens_at: weekday === 1 ? null : '12:00',
  closes_at: weekday === 1 ? null : '00:00',
  past_midnight: weekday !== 1,
}))

export const CLOSURE = {
  id: 'closure-1',
  date: '2027-12-24',
  closed_all_day: true,
  opens_at: null,
  closes_at: null,
  note: 'Nochebuena',
}

export const RULES = {
  min_prep_minutes: 20,
  last_order_before_close_min: 30,
  slot_minutes: 15,
  max_orders_per_slot: 4,
}

export const PAUSE = {
  id: 'pause-1',
  paused_at: '2026-12-07T20:00:00.000Z',
  resume_at: '2026-12-07T20:15:00.000Z',
  ended_at: '2026-12-07T20:10:00.000Z',
  reason: 'Cocina llena',
  by: 'Carmen',
}

export const ZONE = {
  id: 'zone-1',
  name: 'Terraza',
  tables: [{ id: 'table-1', label: 'T1', seats: 4, is_active: true }],
}

export const FAQ = {
  locale: 'es',
  question: '¿Hay terraza?',
  answer: 'Sí.',
  is_published: true,
}

export const CODE = {
  id: 'code-1',
  label: 'Feria',
  max_uses: 5,
  uses: 1,
  expires_at: '2027-01-01T22:59:59.000Z',
  created_at: '2026-12-01T10:00:00.000Z',
}

type Answer = () => Response | Promise<Response>

/** Answers by "METHOD path". Returns the fetch mock so a test can read what was sent. */
export function stubHoursApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/integrations/google-business': json({
      status: 'synced',
      last_synced_at: null,
      last_error: null,
    }),
    'GET /api/v1/venue/hours': json({ weekly: WEEK }),
    'PUT /api/v1/venue/hours': json({ weekly: WEEK }),
    'GET /api/v1/venue/closures': json({ closures: [CLOSURE] }),
    'POST /api/v1/venue/closures': json({ ...CLOSURE, id: 'closure-2' }),
    'DELETE /api/v1/venue/closures/closure-1': json({ id: 'closure-1' }),
    'GET /api/v1/venue/settings': json(RULES),
    'PATCH /api/v1/venue/order-rules': json(RULES),
    'GET /api/v1/venue/pauses': json({ pauses: [PAUSE] }),
    'GET /api/v1/tables': json({ zones: [ZONE] }),
    'PUT /api/v1/tables': json({ zones: [ZONE] }),
    'GET /api/v1/venue/faqs/all': json({ faqs: [FAQ] }),
    'PUT /api/v1/venue/faqs': json({ faqs: [FAQ] }),
    'GET /api/v1/demo-codes': json({ codes: [CODE] }),
    'POST /api/v1/demo-codes': json({ ...CODE, id: 'code-2', code: 'ABC123DEF456' }),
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
