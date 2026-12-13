import { vi } from 'vitest'
import type { Shift } from '../features/dashboard/payments/shift-api'
import { json } from './bar-api'

export const SHIFT_ID = 'a4000000-0000-4000-8000-000000000001'

export const OPEN_SHIFT: Shift = {
  id: SHIFT_ID,
  business_date: '2026-12-13',
  status: 'open',
  opened_by: 'staff-1',
  opened_by_name: 'Iria',
  opened_at: '2026-12-13T11:02:00.000Z',
  float_cents: 25000,
  totals: {
    cash_cents: 61240,
    card_terminal_cents: 94820,
    comped_cents: 2400,
    cash_refunded_cents: 700,
    card_terminal_refunded_cents: 0,
  },
  expected_cash_cents: 85540,
  closed_by: null,
  closed_by_name: null,
  closed_at: null,
  counted_cash_cents: null,
  difference_cents: null,
  note: null,
}

export const CLOSED_SHIFT: Shift = {
  ...OPEN_SHIFT,
  status: 'closed',
  closed_by: 'staff-1',
  closed_by_name: 'Iria',
  closed_at: '2026-12-13T21:30:00.000Z',
  counted_cash_cents: 85120,
  difference_cents: -420,
  note: 'Cambio mal dado',
}

type Answer = () => Response | Promise<Response>

/** Answers the shift routes by "METHOD url". Returns the fetch mock so a test can read what was sent. */
export function stubShiftApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/shifts/current': json({ shift: OPEN_SHIFT }),
    'POST /api/v1/shifts': json(OPEN_SHIFT, 201),
    [`POST /api/v1/shifts/${SHIFT_ID}/close`]: json(CLOSED_SHIFT),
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
