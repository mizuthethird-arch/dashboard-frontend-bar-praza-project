import { ALL_PERMISSIONS } from './permissions'

/**
 * A stand-in for the staff API that answers in the wire format, so the mock and the live API go
 * through the same parsers and the same components. It holds the demo day from the design in
 * memory: pausing, resuming and the Disponible toggle change what the next call returns.
 */

export type Transport = (path: string, init?: RequestInit) => Promise<Response | null>

export type MockOptions = {
  whatsappReady?: boolean
  role?: string
  roleName?: string
  displayName?: string
  permissions?: readonly string[]
  now?: () => number
}

export type MockOrder = {
  id: string
  number: string
  business_date: string
  channel: string
  status: string
  customer_name: string | null
  total_cents: number
  payment_mode: string
  is_asap: boolean
  is_demo: boolean
  pickup_at: string | null
  placed_at: string
  cancelled_at: string | null
  items_count: number
  items_summary: string
}

type MockProduct = {
  id: string
  name: string
  category: string
  prices_cents: number[]
  allergens: string[]
  is_available: boolean
  sold_out_reason: string | null
  badge: string | null
  channel_visibility: string[]
}

const MINUTE = 60_000
/** The demo day's clock: 21:22 in Madrid, when order 42 is twelve minutes late. */
export const DEMO_NOW = Date.parse('2026-10-19T19:22:00Z')
const CLOSES_AT = '2026-10-19T21:30:00Z'
const ORDER_PICKUP = {
  '44': '2026-10-19T19:35:00Z',
  '43': '2026-10-19T19:30:00Z',
  '42': '2026-10-19T19:10:00Z',
  '41': '2026-10-19T19:05:00Z',
  '40': '2026-10-19T18:50:00Z',
} as const

const DEMO_ORDERS: MockOrder[] = [
  order(44, 'Pablo', ORDER_PICKUP['44'], 2, 900, 'new'),
  order(43, 'Ana', ORDER_PICKUP['43'], 1, 1400, 'new'),
  order(42, 'Marcos', ORDER_PICKUP['42'], 2, 1600, 'preparing'),
  order(41, 'Lucía', ORDER_PICKUP['41'], 3, 2300, 'ready'),
  order(40, 'Iria', ORDER_PICKUP['40'], 2, 950, 'collected'),
]

function order(
  number: number,
  customer: string,
  pickup: string,
  items: number,
  total: number,
  status: string,
): MockOrder {
  return {
    id: `o-${number}`,
    number: String(number),
    business_date: pickup.slice(0, 10),
    channel: 'app',
    status,
    customer_name: customer,
    total_cents: total,
    payment_mode: 'at_pickup',
    is_asap: false,
    is_demo: true,
    pickup_at: pickup,
    placed_at: pickup,
    cancelled_at: null,
    items_count: items,
    items_summary: `${items}× plato`,
  }
}

const DEMO_PRODUCTS: MockProduct[] = [
  {
    id: 'p-pulpo',
    name: 'Pulpo á feira',
    category: 'raciones',
    prices_cents: [1100, 1900],
    allergens: ['moluscos'],
    is_available: true,
    sold_out_reason: null,
    badge: null,
    channel_visibility: ['app', 'bar'],
  },
  {
    id: 'p-tortilla',
    name: 'Tortilla de patatas',
    category: 'raciones',
    prices_cents: [300, 1400],
    allergens: ['huevo'],
    is_available: true,
    sold_out_reason: null,
    badge: null,
    channel_visibility: ['app', 'bar'],
  },
  {
    id: 'p-padron',
    name: 'Pimientos de Padrón',
    category: 'raciones',
    prices_cents: [700],
    allergens: [],
    is_available: true,
    sold_out_reason: null,
    badge: null,
    channel_visibility: ['app', 'bar'],
  },
  {
    id: 'p-croquetas',
    name: 'Croquetas de jamón',
    category: 'raciones',
    prices_cents: [500, 900],
    allergens: ['gluten', 'leche', 'huevo'],
    is_available: true,
    sold_out_reason: null,
    badge: null,
    channel_visibility: ['app', 'bar'],
  },
  {
    id: 'p-empanada',
    name: 'Empanada de bonito',
    category: 'raciones',
    prices_cents: [450],
    allergens: ['gluten', 'pescado', 'huevo'],
    is_available: false,
    sold_out_reason: 'agotado',
    badge: null,
    channel_visibility: ['app', 'bar'],
  },
]

const CATEGORIES = [
  { slug: 'raciones', name: 'Raciones' },
  { slug: 'bocadillos', name: 'Bocadillos' },
  { slug: 'postres', name: 'Postres' },
  { slug: 'bebidas', name: 'Bebidas' },
]

const HOURS_GROUPS = [
  { label: 'Lun–Jue', text: '[HORARIO]' },
  { label: 'Vie–Sáb', text: '[HORARIO]' },
  { label: 'Domingo', text: '[HORARIO]' },
]

const DURATION_MINUTES: Record<string, number> = { '15m': 15, '30m': 30 }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** The mock staff API, with the demo day in memory. */
export function createMockServer(options: MockOptions = {}) {
  const now = options.now ?? Date.now
  const permissions = options.permissions ?? ALL_PERMISSIONS
  let orders = DEMO_ORDERS.map((item) => ({ ...item }))
  const products = DEMO_PRODUCTS.map((item) => ({
    ...item,
    prices_cents: [...item.prices_cents],
    allergens: [...item.allergens],
    channel_visibility: [...item.channel_visibility],
  }))
  let pause: { until: string | null; reason: string | null; by: string | null } | null = null
  let nextId = 46

  function status() {
    return {
      accepting_orders: pause === null,
      paused: pause !== null,
      pause,
      open_now: true,
      closes_at: CLOSES_AT,
      demo_mode: true,
    }
  }

  function report() {
    const newOnes = orders.filter((item) => item.status === 'new').length
    const inProgress = orders.filter((item) => item.status === 'preparing').length
    const ready = orders.filter((item) => item.status === 'ready').length
    const collected = orders.filter((item) => item.status === 'collected').length
    return {
      business_date: '2026-10-19',
      orders: {
        total: orders.length,
        new: newOnes,
        in_progress: inProgress,
        ready,
        collected,
        cancelled: 0,
      },
      revenue_cents: 7150,
      app_sales_cents: 7150,
      average_ticket_cents: 1430,
      app_vs_whatsapp: options.whatsappReady
        ? { status: 'ready', days_counted: 7, days_required: 7, app_pct: 42 }
        : { status: 'pending', days_counted: 3, days_required: 7, app_pct: null },
    }
  }

  function productsFor(category: string | null) {
    const items = products.filter((item) => category === null || item.category === category)
    return {
      categories: CATEGORIES.map((item) => ({
        slug: item.slug,
        name: item.name,
        count: products.filter((product) => product.category === item.slug).length,
      })),
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        prices_cents: item.prices_cents,
        allergens: item.allergens,
        is_available: item.is_available,
        sold_out_reason: item.sold_out_reason,
        badge: item.badge,
        channel_visibility: item.channel_visibility,
      })),
    }
  }

  function route(path: string, init: RequestInit | undefined): Response {
    const method = (init?.method ?? 'GET').toUpperCase()
    const url = new URL(path, 'http://mock.local')
    const at = url.pathname

    if (method === 'GET' && at === '/api/v1/reports/today') return json(report())
    if (method === 'GET' && at === '/api/v1/venue/status') return json(status())
    if (method === 'POST' && at === '/api/v1/venue/pause') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { duration?: string }
      const minutes = body.duration ? DURATION_MINUTES[body.duration] : undefined
      const until = minutes ? new Date(now() + minutes * MINUTE).toISOString() : null
      pause = { until, reason: null, by: options.displayName ?? null }
      return json(status())
    }
    if (method === 'DELETE' && at === '/api/v1/venue/pause') {
      pause = null
      return json(status())
    }
    if (method === 'GET' && at === '/api/v1/orders') {
      return json({
        data: orders.slice(0, Number(url.searchParams.get('limit') ?? 50)),
        next_cursor: null,
      })
    }
    if (method === 'GET' && at === '/api/v1/admin/products') {
      return json(productsFor(url.searchParams.get('category')))
    }
    const availability = /^\/api\/v1\/products\/([^/]+)\/availability$/.exec(at)
    if (method === 'PATCH' && availability) {
      const product = products.find((item) => item.id === availability[1])
      if (!product) return json({ error: { code: 'not_found' } }, 404)
      const body = JSON.parse(String(init?.body ?? '{}')) as { is_available?: unknown }
      if (typeof body.is_available !== 'boolean') return json({ error: { code: 'invalid' } }, 422)
      product.is_available = body.is_available
      return new Response(null, { status: 204 })
    }
    if (method === 'GET' && at === '/api/v1/venue/hours') {
      return json({ weekly: [], groups: HOURS_GROUPS, upcoming_closures: [] })
    }
    if (method === 'GET' && at === '/api/v1/venue/settings') return json({ min_prep_minutes: 20 })
    if (method === 'GET' && at === '/api/v1/staff/auth/me') {
      return json({
        staff_id: 'staff-demo',
        display_name: options.displayName ?? 'Ana Ruiz',
        role: options.role ?? 'owner',
        role_name: options.roleName ?? 'Propietaria',
        permissions: [...permissions],
        has_pin: true,
        expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      })
    }
    return json({ error: { code: 'not_found' } }, 404)
  }

  return {
    fetch: async (path: string, init?: RequestInit): Promise<Response | null> => route(path, init),
    addOrder({
      number: wanted,
      ...partial
    }: Partial<Omit<MockOrder, 'number'>> & { number?: number }) {
      const number = wanted ?? nextId
      nextId = Math.max(nextId, number) + 1
      orders = [
        { ...order(number, 'Cliente', new Date(now()).toISOString(), 1, 900, 'new'), ...partial },
        ...orders,
      ]
    },
    clearOrders() {
      orders = []
    },
  }
}
