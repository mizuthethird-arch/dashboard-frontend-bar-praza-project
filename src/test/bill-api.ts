import { vi } from 'vitest'
import type { Bill, Comp, SplitPart, Split } from '../features/dashboard/payments/bill-api'
import { json } from './bar-api'

export const ORDER_ID = 'b1000000-0000-4000-8000-000000000001'
export const PULPO_ID = 'c1000000-0000-4000-8000-000000000001'
export const VINO_ID = 'c1000000-0000-4000-8000-000000000002'
export const PAN_ID = 'c1000000-0000-4000-8000-000000000003'

export const ITEMS = [
  { id: PULPO_ID, name: 'Pulpo á feira', qty: 1, price_cents: 1900 },
  { id: VINO_ID, name: 'Albariño copa', qty: 2, price_cents: 350 },
  { id: PAN_ID, name: 'Pan de Cea', qty: 1, price_cents: 150 },
]

export const BILL: Bill = {
  order_id: ORDER_ID,
  total_cents: 2750,
  paid_cents: 0,
  comped_cents: 0,
  due_cents: 2750,
  items: ITEMS,
  comps: [],
  split: null,
}

export const PARTS: SplitPart[] = [
  { id: 'd1', position: 1, label: null, amount_cents: 1375, lines: null, payment_id: null },
  { id: 'd2', position: 2, label: null, amount_cents: 1375, lines: null, payment_id: null },
]

export const SPLIT: Split = {
  id: 'e1000000-0000-4000-8000-000000000001',
  order_id: ORDER_ID,
  mode: 'equal',
  total_cents: 2750,
  status: 'open',
  parts: PARTS,
}

export const PAYMENT = {
  id: 'f1000000-0000-4000-8000-000000000001',
  order_id: ORDER_ID,
  method: 'cash',
  amount_cents: 1375,
  tendered_cents: 1375,
  change_cents: 0,
  status: 'succeeded',
  refunded_cents: 0,
  split_part_id: 'd1',
  taken_by: 'staff-1',
  taken_by_name: 'Iria',
  created_at: '2026-12-13T12:01:00.000Z',
}

export const ORDER_PAYMENTS = {
  order_id: ORDER_ID,
  paid_cents: 2750,
  refunded_cents: 0,
  items: [
    { ...PAYMENT, amount_cents: 2000, tendered_cents: 2000, split_part_id: null },
    {
      ...PAYMENT,
      id: 'f1000000-0000-4000-8000-000000000002',
      method: 'card_terminal',
      amount_cents: 750,
      tendered_cents: null,
      split_part_id: null,
    },
  ],
}

export const REFUND = {
  id: 'a3000000-0000-4000-8000-000000000001',
  payment_id: PAYMENT.id,
  order_id: ORDER_ID,
  method: 'cash',
  amount_cents: 500,
  reason: 'Plato frío',
  refunded_by: 'staff-1',
  refunded_by_name: 'Uxía',
  created_at: '2026-12-13T12:05:00.000Z',
}

export const COMP: Comp = {
  id: 'a2000000-0000-4000-8000-000000000001',
  order_id: ORDER_ID,
  kind: 'amount',
  amount_cents: 500,
  reason: 'staff',
  lines: null,
}

type Answer = () => Response | Promise<Response>

const BASE = `/api/v1/orders/${ORDER_ID}`

/** Answers the bill routes by "METHOD url". Returns the fetch mock so a test can read what was sent. */
export function stubBillApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    [`GET ${BASE}/bill`]: json(BILL),
    [`POST ${BASE}/split`]: json(SPLIT, 201),
    [`DELETE ${BASE}/split`]: () => new Response(null, { status: 204 }),
    [`POST ${BASE}/payments`]: json(PAYMENT, 201),
    [`POST ${BASE}/comps`]: json(COMP, 201),
    [`GET ${BASE}/payments`]: json(ORDER_PAYMENTS),
    [`POST /api/v1/payments/${PAYMENT.id}/refunds`]: json(REFUND, 201),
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
