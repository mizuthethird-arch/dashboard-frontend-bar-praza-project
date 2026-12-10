/**
 * The shapes the dashboard reads, checked at the boundary. Unknown fields are dropped, a missing or
 * wrongly typed field throws ContractError, and the page never sees raw wire data.
 */

export class ContractError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ContractError'
  }
}

export type Duration = '15m' | '30m' | 'rest_of_day'
export type OrderStatus =
  'new' | 'preparing' | 'ready' | 'collected' | 'open' | 'paid' | 'cancelled'

export type ReportsToday = {
  businessDate: string
  orders: { total: number; new: number; inProgress: number }
  appSalesCents: number
  avgTicketCents: number | null
  avgTicketOrders: number
  appVsWhatsapp: {
    status: 'pending' | 'ready'
    daysCounted: number
    daysRequired: number
    appPct: number | null
  }
}

export type VenueStatus = {
  acceptingOrders: boolean
  paused: boolean
  pause: { until: string | null; reason: string | null; by: string | null } | null
  openNow: boolean
  closesAt: string | null
  demoMode: boolean
}

export type OrderRow = {
  id: string
  number: number
  customerName: string | null
  pickupAt: string | null
  isLate: boolean
  itemsCount: number
  totalCents: number
  status: OrderStatus
  channel: string
}

export type Category = { slug: string; name: string; count: number }

export type Product = {
  id: string
  name: string
  pricesCents: number[]
  allergens: string[]
  isAvailable: boolean
  soldOutReason: string | null
  badge: string | null
  channelVisibility: string[]
}

export type OrdersPage = { items: OrderRow[]; nextCursor: string | null }
export type ProductsPage = { categories: Category[]; items: Product[] }
export type Hours = { groups: { label: string; text: string }[] }
export type Settings = { minPrepMinutes: number }
export type Me = { displayName: string; role: string; permissions: readonly string[] }

const NAME_MAX = 120
const TEXT_MAX = 200
const ORDER_STATUSES: readonly string[] = [
  'new',
  'preparing',
  'ready',
  'collected',
  'open',
  'paid',
  'cancelled',
]
const LATE_STATUSES: readonly string[] = ['new', 'preparing']

type Json = Record<string, unknown>

function record(value: unknown, where: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ContractError(`${where} is not an object`)
  }
  return value as Json
}

function text(value: unknown, where: string, max = TEXT_MAX): string {
  if (typeof value !== 'string' || value.length > max)
    throw new ContractError(`${where} is not text`)
  return value
}

function nullableText(value: unknown, where: string, max = TEXT_MAX): string | null {
  return value === null || value === undefined ? null : text(value, where, max)
}

function calendarDate(value: unknown, where: string): string {
  const date = text(value, where, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) throw new ContractError(`${where} is not a date`)
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const at = new Date(Date.UTC(year, month - 1, day))
  if (at.getUTCFullYear() !== year || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) {
    throw new ContractError(`${where} is not a date`)
  }
  return date
}

function instant(value: unknown, where: string): string {
  const time = text(value, where, 40)
  if (!ISO_8601.test(time) || Number.isNaN(Date.parse(time)))
    throw new ContractError(`${where} is not a time`)
  return time
}

function nullableInstant(value: unknown, where: string): string | null {
  return value === null || value === undefined ? null : instant(value, where)
}

function count(value: unknown, where: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ContractError(`${where} is not a whole number`)
  }
  return value
}

function flag(value: unknown, where: string): boolean {
  if (typeof value !== 'boolean') throw new ContractError(`${where} is not true or false`)
  return value
}

const MAX_LIST = 200
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

function list<T>(value: unknown, where: string, read: (item: unknown, index: number) => T): T[] {
  if (!Array.isArray(value) || value.length > MAX_LIST)
    throw new ContractError(`${where} is not a list`)
  return value.map((item, index) => read(item, index))
}

function strings(value: unknown, where: string): string[] {
  return list(value, where, (item) => text(item, where, 64))
}

const PENDING_TALLY = { status: 'pending', days_counted: 0, days_required: 7, app_pct: null }

function appVsWhatsapp(value: unknown): ReportsToday['appVsWhatsapp'] {
  const app = record(value ?? PENDING_TALLY, 'app_vs_whatsapp')
  const status = app.status
  if (status !== 'pending' && status !== 'ready') throw new ContractError('app status is unknown')
  return {
    status,
    daysCounted: count(app.days_counted, 'days_counted'),
    daysRequired: count(app.days_required, 'days_required'),
    appPct:
      app.app_pct === null || app.app_pct === undefined ? null : count(app.app_pct, 'app_pct'),
  }
}

/** Reads GET /reports/today as described in @barpraza/contracts reports.yaml (TodayReport). */
export function parseReportsToday(body: unknown): ReportsToday {
  const root = record(body, 'reports')
  const orders = record(root.orders, 'orders')
  const total = count(orders.total, 'orders.total')
  const cancelled = count(orders.cancelled, 'orders.cancelled')
  if (cancelled > total) throw new ContractError('orders.cancelled is over orders.total')
  const average = root.average_ticket_cents

  return {
    businessDate: calendarDate(root.business_date, 'business_date'),
    orders: {
      total,
      new: count(orders.new, 'orders.new'),
      inProgress:
        count(orders.in_progress, 'orders.in_progress') + count(orders.ready, 'orders.ready'),
    },
    appSalesCents: count(root.app_sales_cents, 'app_sales_cents'),
    avgTicketCents: average === null ? null : count(average, 'average_ticket_cents'),
    avgTicketOrders: total - cancelled,
    appVsWhatsapp: appVsWhatsapp(root.app_vs_whatsapp),
  }
}

export function parseVenueStatus(body: unknown): VenueStatus {
  const root = record(body, 'venue status')
  const pause = root.pause === null || root.pause === undefined ? null : record(root.pause, 'pause')

  return {
    acceptingOrders: flag(root.accepting_orders, 'accepting_orders'),
    paused: flag(root.paused, 'paused'),
    pause: pause
      ? {
          until: nullableInstant(pause.until, 'pause.until'),
          reason: nullableText(pause.reason, 'pause.reason', TEXT_MAX),
          by: nullableText(pause.by, 'pause.by', NAME_MAX),
        }
      : null,
    openNow: flag(root.open_now, 'open_now'),
    closesAt: nullableInstant(root.closes_at, 'closes_at'),
    demoMode: flag(root.demo_mode, 'demo_mode'),
  }
}

function orderNumber(value: unknown): number {
  const number = typeof value === 'number' ? String(value) : value
  if (typeof number !== 'string' || !/^\d{1,9}$/.test(number)) {
    throw new ContractError('order.number is not a number')
  }
  return Number(number)
}

function order(item: unknown, now: number): OrderRow {
  const row = record(item, 'order')
  const status = row.status
  if (typeof status !== 'string' || !ORDER_STATUSES.includes(status)) {
    throw new ContractError('order status is unknown')
  }
  const pickupAt = nullableInstant(row.pickup_at, 'order.pickup_at')
  return {
    id: text(row.id, 'order.id', 64),
    number: orderNumber(row.number),
    customerName: nullableText(row.customer_name, 'order.customer_name', NAME_MAX),
    pickupAt,
    isLate: pickupAt !== null && LATE_STATUSES.includes(status) && Date.parse(pickupAt) < now,
    itemsCount: count(row.items_count, 'order.items_count'),
    totalCents: count(row.total_cents, 'order.total_cents'),
    status: status as OrderStatus,
    channel: text(row.channel, 'order.channel', 32),
  }
}

/** Reads GET /orders from bp-ordering; an order is late when it is not ready and its pickup time has passed. */
export function parseOrders(body: unknown, now: number): OrdersPage {
  const root = record(body, 'orders')
  return {
    items: list(root.data, 'orders.data', (item) => order(item, now)),
    nextCursor: nullableText(root.next_cursor, 'next_cursor', 200),
  }
}

function product(item: unknown): Product {
  const row = record(item, 'product')
  return {
    id: text(row.id, 'product.id', 64),
    name: text(row.name, 'product.name', NAME_MAX),
    pricesCents: list(row.prices_cents, 'product.prices_cents', (price) => count(price, 'price')),
    allergens: strings(row.allergens, 'product.allergens'),
    isAvailable: flag(row.is_available, 'product.is_available'),
    soldOutReason: nullableText(row.sold_out_reason, 'product.sold_out_reason'),
    badge: nullableText(row.badge, 'product.badge', 40),
    channelVisibility: strings(row.channel_visibility, 'product.channel_visibility'),
  }
}

export function parseProducts(body: unknown): ProductsPage {
  const root = record(body, 'products')
  return {
    categories: list(root.categories, 'categories', (item) => {
      const category = record(item, 'category')
      return {
        slug: text(category.slug, 'category.slug', 40),
        name: text(category.name, 'category.name', 40),
        count: count(category.count, 'category.count'),
      }
    }),
    items: list(root.items, 'products.items', product),
  }
}

export function parseHours(body: unknown): Hours {
  const root = record(body, 'hours')
  return {
    groups: list(root.groups, 'hours.groups', (item) => {
      const group = record(item, 'hours group')
      return {
        label: text(group.label, 'group.label', 40),
        text: text(group.text, 'group.text', 120),
      }
    }),
  }
}

export function parseSettings(body: unknown): Settings {
  const root = record(body, 'settings')
  return { minPrepMinutes: count(root.min_prep_minutes, 'min_prep_minutes') }
}

export function parseMe(body: unknown): Me {
  const root = record(body, 'me')
  return {
    displayName: text(root.display_name, 'display_name', NAME_MAX),
    role: text(root.role, 'role', 32),
    permissions: strings(root.permissions ?? [], 'permissions'),
  }
}
