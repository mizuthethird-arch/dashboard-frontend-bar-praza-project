import { vi } from 'vitest'
import { json } from './bar-api'

const line = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  variant_id: 'v-croq',
  name: 'Croquetas · Ración',
  qty: 2,
  unit_price_cents: 650,
  line_cents: 1300,
  note: null,
  station: null,
  version: 1,
  sent_at: null,
  served_at: null,
  voided_at: null,
  ...over,
})

export const TICKET = {
  id: 't1',
  number: '12',
  status: 'open',
  channel: 'table',
  table_id: 'tb4',
  customer_name: null,
  placed_at: '2026-11-20T12:02:00.000Z',
  total_cents: 1300,
  lines: [line('l1')],
}

export const BAR_TICKET = {
  ...TICKET,
  id: 't2',
  number: '13',
  channel: 'bar',
  table_id: null,
  total_cents: 900,
  lines: [
    line('l2', {
      name: 'Caña',
      qty: 1,
      line_cents: 300,
      sent_at: '2026-11-20T12:10:00.000Z',
      station: 'kitchen',
    }),
    line('l3', {
      name: 'Pulpo',
      qty: 1,
      line_cents: 600,
      sent_at: '2026-11-20T12:10:00.000Z',
      served_at: '2026-11-20T12:15:00.000Z',
    }),
    line('l4', {
      name: 'Tortilla',
      qty: 1,
      line_cents: 0,
      voided_at: '2026-11-20T12:12:00.000Z',
      sent_at: '2026-11-20T12:10:00.000Z',
    }),
  ],
}

export const PHONE_TICKET = {
  ...TICKET,
  id: 't3',
  number: '14',
  channel: 'phone',
  table_id: null,
  customer_name: 'Xan',
  lines: [],
}

export const ZONES = {
  zones: [
    {
      id: 'z1',
      name: 'Terraza',
      tables: [
        { id: 'tb4', label: 'Mesa 4', seats: 4, is_active: true },
        { id: 'tb5', label: 'Mesa 5', seats: 2, is_active: false },
      ],
    },
  ],
}

const item = (
  id: string,
  name: string,
  variants: { id: string; name: string; price_cents: number }[],
  available = true,
) => ({
  id,
  name,
  description: null,
  badge: null,
  photo_url: null,
  photo_thumb_url: null,
  variants,
  prices_cents: variants.map((variant) => variant.price_cents),
  is_available: available,
  sold_out_reason: available ? null : 'stock',
  allergens: [],
  pairs_with: [],
})

export const MENU = {
  categories: [
    {
      slug: 'raciones',
      name: 'Raciones',
      items: [
        item('p1', 'Croquetas', [{ id: 'v-croq', name: 'Ración', price_cents: 650 }]),
        item('p2', 'Pulpo', [{ id: 'v-pulpo', name: 'Media', price_cents: 900 }], false),
      ],
    },
    {
      slug: 'bebidas',
      name: 'Bebidas',
      items: [item('p3', 'Caña', [{ id: 'v-cana', name: 'Caña', price_cents: 300 }])],
    },
  ],
}

const option = (id: string, name: string, cents: number, extra = {}) => ({
  id,
  name,
  price_delta_cents: cents,
  ...extra,
})

/** Raxo with a sauce to choose and up to two extras. */
export const RAXO = {
  ...item('p4', 'Raxo', [{ id: 'v-raxo', name: 'Ración', price_cents: 1000 }]),
  modifier_groups: [
    {
      id: 'g1',
      name: 'Salsa',
      min_choices: 1,
      max_choices: 1,
      modifiers: [option('m-dulce', 'Dulce', 0), option('m-picante', 'Picante', 50)],
    },
    {
      id: 'g2',
      name: 'Extras',
      min_choices: 0,
      max_choices: 2,
      modifiers: [
        option('m-queso', 'Queso', 150),
        option('m-bacon', 'Bacon', 200),
        option('m-huevo', 'Huevo', 100),
      ],
    },
  ],
}

export const LUNCH = {
  id: 'b1',
  name: 'Menú del día',
  description: null,
  price_cents: 1350,
  days: [1, 2, 3, 4, 5],
  starts_at: '13:00',
  ends_at: '16:00',
  courses: [
    {
      name: 'Primero',
      options: [
        option('o-caldo', 'Caldo', 0, { variant_id: 'v1', is_available: true, allergens: [] }),
        option('o-pulpo', 'Pulpo', 300, { variant_id: 'v2', is_available: false, allergens: [] }),
      ],
    },
    {
      name: 'Segundo',
      options: [
        option('o-raxo', 'Raxo', 0, { variant_id: 'v3', is_available: true, allergens: [] }),
      ],
    },
  ],
}

/** The menu with one more category, whose dish has groups, and a combo. */
export const MENU_WITH_CHOICES = {
  categories: [...MENU.categories, { slug: 'carnes', name: 'Carnes', items: [RAXO] }],
  bundles: [LUNCH],
}

type Answer = () => Response | Promise<Response>

/** Answers the take-order routes by "METHOD url". Returns the fetch mock so a test can read the calls. */
export function stubTakeOrderApi(overrides: Record<string, Answer> = {}) {
  const added = {
    ...TICKET,
    lines: [...TICKET.lines, line('l9', { name: 'Caña', qty: 1, line_cents: 300 })],
    total_cents: 1600,
  }
  const answers: Record<string, Answer> = {
    'GET /api/v1/staff/orders': json({ tickets: [TICKET, BAR_TICKET] }),
    'GET /api/v1/tables': json(ZONES),
    'GET /api/v1/menu': json(MENU),
    'POST /api/v1/staff/orders': json(
      { ...TICKET, id: 'tn', number: '15', lines: [], total_cents: 0 },
      201,
    ),
    'POST /api/v1/orders/t1/items': json(added, 201),
    'POST /api/v1/orders/tn/items': json(added, 201),
    'DELETE /api/v1/orders/t1/items/l1': json({ ...TICKET, lines: [], total_cents: 0 }),
    'POST /api/v1/orders/t1/send-to-kitchen': json({
      ...TICKET,
      lines: [line('l1', { sent_at: '2026-11-20T12:20:00.000Z', station: 'kitchen' })],
    }),
    'POST /api/v1/orders/t2/items/l2/served': json({
      ...BAR_TICKET,
      lines: [
        { ...BAR_TICKET.lines[0], served_at: '2026-11-20T12:30:00.000Z' },
        ...BAR_TICKET.lines.slice(1),
      ],
    }),
    ...overrides,
  }
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

export const refusal = (status: number, code: string) => () =>
  new Response(JSON.stringify({ error: { code, message: code } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
