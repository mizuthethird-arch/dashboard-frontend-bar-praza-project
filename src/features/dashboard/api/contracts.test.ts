import { describe, expect, it } from 'vitest'
import {
  ContractError,
  parseHours,
  parseMe,
  parseOrders,
  parseProducts,
  parseReportsToday,
  parseSettings,
  parseVenueStatus,
} from './contracts'

const REPORT = {
  business_date: '2026-10-19',
  orders: { total: 5, new: 2, in_progress: 2, ready: 0, collected: 0, cancelled: 0 },
  app_sales_cents: 7150,
  revenue_cents: 0,
  average_ticket_cents: 1430,
  app_vs_whatsapp: { status: 'pending', days_counted: 3, days_required: 7, app_pct: null },
}

describe('[SEC] REQ-contracts: the API answers are checked at the boundary', () => {
  it('reads the reports answer into typed fields', () => {
    expect(parseReportsToday(REPORT)).toEqual({
      businessDate: '2026-10-19',
      orders: { total: 5, new: 2, inProgress: 2 },
      appSalesCents: 7150,
      avgTicketCents: 1430,
      avgTicketOrders: 5,
      appVsWhatsapp: { status: 'pending', daysCounted: 3, daysRequired: 7, appPct: null },
    })
  })

  it('counts the billed orders without the cancelled ones and keeps a null average ticket', () => {
    const parsed = parseReportsToday({
      ...REPORT,
      orders: { ...REPORT.orders, total: 6, in_progress: 1, ready: 2, cancelled: 2 },
      average_ticket_cents: null,
    })

    expect(parsed.orders.inProgress).toBe(3)
    expect(parsed.avgTicketOrders).toBe(4)
    expect(parsed.avgTicketCents).toBeNull()
  })

  it('treats a report without the WhatsApp tally as pending', () => {
    const withoutTally: Record<string, unknown> = { ...REPORT }
    delete withoutTally.app_vs_whatsapp

    expect(parseReportsToday(withoutTally).appVsWhatsapp).toEqual({
      status: 'pending',
      daysCounted: 0,
      daysRequired: 7,
      appPct: null,
    })
  })

  it('refuses more cancelled orders than orders', () => {
    expect(() =>
      parseReportsToday({ ...REPORT, orders: { ...REPORT.orders, total: 1, cancelled: 2 } }),
    ).toThrow(ContractError)
    expect(() => parseReportsToday({ ...REPORT, average_ticket_cents: -5 })).toThrow(ContractError)
  })

  it('drops fields the page does not know', () => {
    const parsed = parseReportsToday({ ...REPORT, secret_token: 'abc', extra: { a: 1 } })

    expect(Object.keys(parsed)).not.toContain('secret_token')
    expect(Object.keys(parsed)).not.toContain('extra')
  })

  it('refuses a reports answer with a missing or wrongly typed field', () => {
    expect(() => parseReportsToday({ ...REPORT, orders: undefined })).toThrow(ContractError)
    expect(() => parseReportsToday({ ...REPORT, app_sales_cents: '71,50' })).toThrow(ContractError)
    expect(() => parseReportsToday({ ...REPORT, app_sales_cents: -1 })).toThrow(ContractError)
    expect(() => parseReportsToday({ ...REPORT, business_date: '2026-10-1' })).toThrow(
      ContractError,
    )
    expect(() => parseReportsToday({ ...REPORT, app_sales_cents: 1.5 })).toThrow(ContractError)
    expect(() => parseReportsToday(null)).toThrow(ContractError)
    expect(() => parseReportsToday('<script>')).toThrow(ContractError)
  })

  it('reads the venue status with and without a pause', () => {
    const open = parseVenueStatus({
      accepting_orders: true,
      paused: false,
      pause: null,
      open_now: true,
      closes_at: '2026-10-19T23:30:00+02:00',
      demo_mode: true,
    })
    expect(open.paused).toBe(false)
    expect(open.pause).toBeNull()

    const paused = parseVenueStatus({
      accepting_orders: false,
      paused: true,
      pause: { until: '2026-10-19T21:50:00+02:00', reason: null, by: 'Ana' },
      open_now: true,
      closes_at: null,
      demo_mode: false,
    })
    expect(paused.pause?.until).toBe('2026-10-19T21:50:00+02:00')
  })

  const NOW = Date.parse('2026-10-19T19:22:00Z')
  const ROW = {
    id: 'o-42',
    number: '42',
    business_date: '2026-10-19',
    channel: 'app',
    status: 'preparing',
    customer_name: 'Marcos',
    total_cents: 1600,
    payment_mode: 'at_pickup',
    is_asap: false,
    is_demo: false,
    pickup_at: '2026-10-19T19:10:00.000Z',
    placed_at: '2026-10-19T18:40:00.000Z',
    cancelled_at: null,
    items_count: 2,
    items_summary: '2× Caña',
  }

  it('reads the bp-ordering list and keeps the cursor', () => {
    const page = parseOrders({ data: [ROW], next_cursor: 'abc' }, NOW)

    expect(page.items[0]).toEqual({
      id: 'o-42',
      number: 42,
      customerName: 'Marcos',
      pickupAt: '2026-10-19T19:10:00.000Z',
      isLate: true,
      itemsCount: 2,
      totalCents: 1600,
      status: 'preparing',
      channel: 'app',
    })
    expect(page.nextCursor).toBe('abc')
  })

  it('marks late only a new or preparing order whose pickup time has passed', () => {
    const late = (status: string, pickup: string | null) =>
      parseOrders({ data: [{ ...ROW, status, pickup_at: pickup }], next_cursor: null }, NOW)
        .items[0].isLate

    expect(late('new', '2026-10-19T19:21:00Z')).toBe(true)
    expect(late('preparing', '2026-10-19T19:30:00Z')).toBe(false)
    expect(late('preparing', '2026-10-19T19:22:00Z')).toBe(false)
    expect(late('ready', '2026-10-19T19:00:00Z')).toBe(false)
    expect(late('new', null)).toBe(false)
  })

  it('reads a bar ticket with no customer name and no pickup time', () => {
    const order = parseOrders(
      {
        data: [{ ...ROW, status: 'open', channel: 'bar', customer_name: null, pickup_at: null }],
        next_cursor: null,
      },
      NOW,
    ).items[0]

    expect(order.customerName).toBeNull()
    expect(order.pickupAt).toBeNull()
    expect(order.status).toBe('open')
  })

  it.each(['open', 'paid', 'cancelled', 'collected', 'ready', 'new'])(
    'accepts status %s',
    (status) => {
      expect(
        parseOrders({ data: [{ ...ROW, status }], next_cursor: null }, NOW).items[0].status,
      ).toBe(status)
    },
  )

  it('refuses an order status the page has no badge for', () => {
    expect(() =>
      parseOrders({ data: [{ ...ROW, status: 'exploded' }], next_cursor: null }, NOW),
    ).toThrow(ContractError)
  })

  it.each(['', '4a', '-1', 'x'.repeat(20)])('refuses an order number like %j', (number) => {
    expect(() => parseOrders({ data: [{ ...ROW, number }], next_cursor: null }, NOW)).toThrow(
      ContractError,
    )
  })

  it('accepts an empty list and refuses a customer name longer than the limit', () => {
    expect(parseOrders({ data: [], next_cursor: null }, NOW).items).toEqual([])
    const order = { ...ROW, customer_name: 'x'.repeat(121) }
    expect(() => parseOrders({ data: [order], next_cursor: null }, NOW)).toThrow(ContractError)
  })

  it('refuses the old list shape without data', () => {
    expect(() => parseOrders({ items: [], next_cursor: null }, NOW)).toThrow(ContractError)
  })

  it('keeps hostile text as plain text, unchanged, for the page to render as text', () => {
    const product = {
      id: 'p-1',
      name: '<img src=x onerror=alert(1)>',
      prices_cents: [1100],
      allergens: ['moluscos'],
      is_available: true,
      sold_out_reason: null,
      badge: null,
      channel_visibility: ['app'],
    }
    const parsed = parseProducts({
      categories: [{ slug: 'raciones', name: 'Raciones', count: 1 }],
      items: [product],
    })

    expect(parsed.items[0].name).toBe('<img src=x onerror=alert(1)>')
  })

  it('reads products and categories, and refuses a price that is not whole cents', () => {
    const product = {
      id: 'p-1',
      name: 'Pulpo á feira',
      prices_cents: [1100, 1900],
      allergens: ['moluscos'],
      is_available: true,
      sold_out_reason: null,
      badge: null,
      channel_visibility: ['app'],
    }
    const parsed = parseProducts({
      categories: [{ slug: 'raciones', name: 'Raciones', count: 1 }],
      items: [product],
    })
    expect(parsed.categories[0].slug).toBe('raciones')
    expect(parsed.items[0].pricesCents).toEqual([1100, 1900])

    expect(() =>
      parseProducts({ categories: [], items: [{ ...product, prices_cents: [11.5] }] }),
    ).toThrow(ContractError)
  })

  it('reads hours groups and the minimum preparation time', () => {
    const hours = parseHours({
      weekly: [],
      groups: [{ label: 'Lun–Jue', text: '[HORARIO]' }],
      upcoming_closures: [],
    })
    expect(hours.groups).toEqual([{ label: 'Lun–Jue', text: '[HORARIO]' }])
    expect(parseSettings({ min_prep_minutes: 20, other: true })).toEqual({ minPrepMinutes: 20 })
    expect(() => parseSettings({ min_prep_minutes: '20' })).toThrow(ContractError)
  })

  it('reads the signed-in user with the permissions the menu is built from', () => {
    const me = parseMe({
      staff_id: 's-1',
      display_name: 'Ana Ruiz',
      role: 'owner',
      role_name: 'Propietaria',
      permissions: ['orders.pause'],
      has_pin: true,
    })
    expect(me.permissions).toEqual(['orders.pause'])
    expect(() =>
      parseMe({
        staff_id: 's-1',
        display_name: 'Ana',
        role: 'owner',
        role_name: 'Propietaria',
        permissions: [1],
        has_pin: true,
      }),
    ).toThrow()
  })
})

describe('[SEC] REQ-contracts: the share of the app and the venue status', () => {
  it('reads a counted WhatsApp week with its percentage, and a venue with no close time', () => {
    const report = parseReportsToday({
      business_date: '2026-10-19',
      orders: { total: 0, new: 0, in_progress: 0, ready: 0, collected: 0, cancelled: 0 },
      app_sales_cents: 0,
      revenue_cents: 0,
      average_ticket_cents: 0,
      app_vs_whatsapp: { status: 'ready', days_counted: 7, days_required: 7, app_pct: 42 },
    })
    expect(report.appVsWhatsapp).toEqual({
      status: 'ready',
      daysCounted: 7,
      daysRequired: 7,
      appPct: 42,
    })

    const status = parseVenueStatus({
      accepting_orders: true,
      paused: false,
      pause: undefined,
      open_now: false,
      closes_at: undefined,
      demo_mode: false,
    })
    expect(status.pause).toBeNull()
    expect(status.closesAt).toBeNull()
  })
})

describe('[SEC] REQ-contracts: dates and times are real ones', () => {
  const ORDER = {
    id: 'o-1',
    number: '1',
    customer_name: 'Ana',
    pickup_at: '2026-10-19T21:10:00+02:00',
    items_count: 1,
    total_cents: 900,
    status: 'new',
    channel: 'app',
  }

  it('refuses a business date that is not in the calendar', () => {
    expect(() => parseReportsToday({ ...REPORT, business_date: '2026-02-30' })).toThrow(
      ContractError,
    )
  })

  it('refuses a pickup time that is not a time, and keeps a real one', () => {
    expect(() =>
      parseOrders({ data: [{ ...ORDER, pickup_at: 'not a time' }], next_cursor: null }, 0),
    ).toThrow(ContractError)
    expect(parseOrders({ data: [ORDER], next_cursor: null }, 0).items[0].pickupAt).toBe(
      ORDER.pickup_at,
    )
  })

  it('refuses a pause end that is markup, not a time', () => {
    expect(() =>
      parseVenueStatus({
        accepting_orders: false,
        paused: true,
        pause: { until: '<script>', reason: null, by: null },
        open_now: true,
        closes_at: null,
        demo_mode: false,
      }),
    ).toThrow(ContractError)
  })
})

describe('[SEC] REQ-contracts: calendar edges', () => {
  it('refuses a month that does not exist, a date with no day, and a number for a date', () => {
    const report = {
      business_date: '2026-13-01',
      orders: { total: 0, new: 0, in_progress: 0, ready: 0, collected: 0, cancelled: 0 },
      app_sales_cents: 0,
      revenue_cents: 0,
      average_ticket_cents: 0,
      app_vs_whatsapp: { status: 'pending', days_counted: 0, days_required: 7, app_pct: null },
    }
    expect(() => parseReportsToday(report)).toThrow(ContractError)
    expect(() => parseReportsToday({ ...report, business_date: '2026-10' })).toThrow(ContractError)
    expect(() => parseReportsToday({ ...report, business_date: 20261019 })).toThrow(ContractError)
  })
})
