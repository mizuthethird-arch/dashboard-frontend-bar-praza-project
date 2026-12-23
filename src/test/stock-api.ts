import { vi } from 'vitest'
import { json } from './bar-api'

export const RIAS = {
  id: 's1000000-0000-4000-8000-000000000001',
  name: 'Mariscos Rías',
  phone: '+34 986 123 114',
  email: 'pedidos@rias.test',
  notes: 'Reparte martes y viernes',
  created_at: '2026-12-01T10:00:00.000Z',
}

export const PULPO = {
  id: 'i1000000-0000-4000-8000-000000000001',
  name: 'Pulpo cocido',
  unit: 'g',
  on_hand_milli: 1_200_000,
  min_level_milli: 3_000_000,
  below_min: true,
  tracking: true,
  supplier_id: RIAS.id,
  barcode: null,
  used_in: ['Pulpo á feira'],
  portions: [{ dish: 'Pulpo á feira', quantities_milli: [250_000, 130_000] }],
  archived_at: null,
  updated_at: '2026-12-10T10:00:00.000Z',
}

export const ACEITE = {
  ...PULPO,
  id: 'i1000000-0000-4000-8000-000000000002',
  name: 'Aceite de oliva',
  unit: 'ml',
  on_hand_milli: 7_000_000,
  min_level_milli: 5_000_000,
  below_min: false,
  supplier_id: null,
  used_in: [],
  portions: [],
}

export const ESTRELLA = {
  ...ACEITE,
  id: 'i1000000-0000-4000-8000-000000000003',
  name: 'Estrella Galicia',
  unit: 'unit',
  on_hand_milli: 18_000,
  min_level_milli: 48_000,
  below_min: true,
  tracking: false,
  archived_at: '2026-12-09T10:00:00.000Z',
}

export const ENTRADA = {
  id: 'm1000000-0000-4000-8000-000000000001',
  stock_item_id: PULPO.id,
  kind: 'in',
  delta_milli: 2_000_000,
  on_hand_after_milli: 3_200_000,
  note: 'Albarán 12',
  staff_id: 'st1',
  staff_name: 'Uxía',
  created_at: '2026-12-10T09:30:00.000Z',
}

export const MERMA = {
  ...ENTRADA,
  id: 'm1000000-0000-4000-8000-000000000002',
  stock_item_id: ACEITE.id,
  kind: 'waste',
  delta_milli: -500_000,
  on_hand_after_milli: 6_500_000,
  note: null,
  created_at: '2026-12-10T08:00:00.000Z',
}

export const COUNT = {
  id: 'c1000000-0000-4000-8000-000000000001',
  status: 'open',
  started_at: '2026-12-10T10:40:00.000Z',
  started_by: 'Carmen',
  closed_at: null,
  closed_by: null,
  lines: [
    {
      stock_item_id: ACEITE.id,
      name: ACEITE.name,
      unit: 'ml',
      expected_milli: 7_000_000,
      counted_milli: 7_000_000,
      delta_milli: 0,
    },
    {
      stock_item_id: PULPO.id,
      name: PULPO.name,
      unit: 'g',
      expected_milli: 1_200_000,
      counted_milli: null,
      delta_milli: null,
    },
  ],
}

export const COUNT_LINES = `/api/v1/stock/counts/${COUNT.id}/lines`
export const COUNT_CLOSE = `/api/v1/stock/counts/${COUNT.id}/close`

export const SHOPPING_PULPO = {
  stock_item_id: PULPO.id,
  name: PULPO.name,
  unit: 'g',
  on_hand_milli: 1_200_000,
  min_level_milli: 3_000_000,
  quantity_milli: 1_800_000,
  bought: false,
  supplier_id: RIAS.id,
  supplier_name: RIAS.name,
}

export const SHOPPING_PAN = {
  stock_item_id: 'i1000000-0000-4000-8000-000000000004',
  name: 'Pan de Cea',
  unit: 'unit',
  on_hand_milli: 2_000,
  min_level_milli: 10_000,
  quantity_milli: 8_000,
  bought: true,
  supplier_id: null,
  supplier_name: null,
}

/** The id the fake bp-ops gives a new share link. */
export const SHARE_LINK_ID = 'tok-abc'

export const SHOPPING_LINE = `/api/v1/shopping-list/items/${PULPO.id}`

type Answer = () => Response | Promise<Response>

/** Answers the inventory routes by "METHOD path". Returns the fetch mock so a test can read what was sent. */
export function stubStockApi(overrides: Record<string, Answer> = {}) {
  const answers: Record<string, Answer> = {
    'GET /api/v1/stock': json({ items: [PULPO, ACEITE, ESTRELLA] }),
    'GET /api/v1/suppliers': json({ items: [RIAS] }),
    'POST /api/v1/stock/items': json({ ...ACEITE, id: 'new', name: 'Pan' }, 201),
    [`PATCH /api/v1/stock/items/${PULPO.id}`]: json({ ...PULPO, min_level_milli: 4_000_000 }),
    'POST /api/v1/suppliers': json({ ...RIAS, id: 'new-s', name: 'Panadería' }, 201),
    'GET /api/v1/stock/movements': json({ movements: [ENTRADA, MERMA], next_cursor: null }),
    'POST /api/v1/stock/movements': json(
      { movement: ENTRADA, item: { ...PULPO, on_hand_milli: 3_200_000, below_min: false } },
      201,
    ),
    'GET /api/v1/stock/counts/current': json({ error: { code: 'not_found', message: 'x' } }, 404),
    'POST /api/v1/stock/counts': json(COUNT, 201),
    [`PUT ${COUNT_LINES}`]: json(COUNT),
    [`POST ${COUNT_CLOSE}`]: json({ ...COUNT, status: 'closed', closed_by: 'Carmen' }),
    'GET /api/v1/shopping-list': json({ lines: [SHOPPING_PULPO, SHOPPING_PAN] }),
    [`PATCH ${SHOPPING_LINE}`]: json({ ...SHOPPING_PULPO, bought: true }),
    'POST /api/v1/shopping-list/share': json(
      { token: SHARE_LINK_ID, expires_at: '2026-12-18T10:00:00.000Z' },
      201,
    ),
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

/** The JSON body of the last call to "METHOD path". */
export function sentBody(fetcher: ReturnType<typeof stubStockApi>, method: string, path: string) {
  const call = fetcher.mock.calls
    .filter(([url, init]) => url === path && init?.method === method)
    .at(-1)
  return JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>
}
