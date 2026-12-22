import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { OrderStatus } from '../api/contracts'

export const PAGE_SIZE = 25

export type Period = 'today' | 'yesterday' | 'last_7_days'

export type OrderQuery = { period: Period; q: string; cursor: string | null }

export type OrderItem = {
  id: string
  number: string
  channel: string
  status: OrderStatus
  customer_name: string | null
  total_cents: number
  pickup_at: string | null
  placed_at: string
  items_count: number
  items_summary: string
}

export type OrderPage = { items: OrderItem[]; next_cursor: string | null }

export type OrderLine = {
  variant_id: string
  name: string
  qty: number
  unit_price_cents: number
  line_cents: number
  note: string | null
  modifiers?: { name: string }[]
}

export type OrderDetail = {
  id: string
  number: string
  status: OrderStatus
  channel: string
  customer_name: string | null
  pickup_at: string | null
  placed_at: string
  total_cents: number
  items: OrderLine[]
}

export type TimelineEntry = {
  type: string
  from_status: string | null
  to_status: string | null
  actor_kind: string
  staff_name: string | null
  device_name: string | null
  at: string
}

export type CancelResult = { kind: 'done'; order: OrderDetail } | { kind: 'conflict' }

const NO_STORE: RequestInit = { cache: 'no-store' }

async function call(path: string, init: RequestInit): Promise<Response | null> {
  const response = await attempt(path, init)
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 404) return null
  return response
}

async function body(response: Response): Promise<unknown> {
  if (!response.ok) throw errorForStatus(response.status)
  return response.json().catch(() => {
    throw new ApiError('contract')
  })
}

const isText = (value: unknown) => typeof value === 'string'
const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'

function isOrderItem(row: unknown): row is OrderItem {
  return (
    isRecord(row) &&
    isText(row.id) &&
    isText(row.number) &&
    isText(row.status) &&
    isTextOrNull(row.customer_name) &&
    typeof row.total_cents === 'number' &&
    isTextOrNull(row.pickup_at) &&
    isText(row.placed_at) &&
    typeof row.items_count === 'number'
  )
}

function isOrderDetail(row: unknown): row is OrderDetail {
  return (
    isRecord(row) &&
    isText(row.id) &&
    isText(row.number) &&
    isText(row.status) &&
    typeof row.total_cents === 'number' &&
    Array.isArray(row.items)
  )
}

function isTimelineEntry(row: unknown): row is TimelineEntry {
  return isRecord(row) && isText(row.type) && isText(row.at)
}

/** The query string of one page of orders, without empty filters. */
export function listPath(query: OrderQuery): string {
  const params = new URLSearchParams({ period: query.period, limit: String(PAGE_SIZE) })
  if (query.q.trim()) params.set('q', query.q.trim())
  if (query.cursor) params.set('cursor', query.cursor)
  return `/api/v1/orders?${params.toString()}`
}

/** One page of orders from the ordering service, newest first. */
export async function loadOrders(query: OrderQuery): Promise<OrderPage> {
  const response = await call(listPath(query), NO_STORE)
  const page = response ? await body(response) : null
  const data = isRecord(page) ? page.data : undefined
  if (!isRecord(page) || !Array.isArray(data) || !data.every(isOrderItem)) {
    throw new ApiError('contract')
  }
  return { items: data, next_cursor: isText(page.next_cursor) ? String(page.next_cursor) : null }
}

/** One order with its lines, or null when it does not exist. */
export async function loadOrder(id: string): Promise<OrderDetail | null> {
  const response = await call(`/api/v1/orders/${encodeURIComponent(id)}`, NO_STORE)
  if (!response) return null
  const order = await body(response)
  if (!isOrderDetail(order)) throw new ApiError('contract')
  return order
}

/** The status changes of an order with who made them and on which device. */
export async function loadTimeline(id: string): Promise<TimelineEntry[]> {
  const response = await call(`/api/v1/orders/${encodeURIComponent(id)}/timeline`, NO_STORE)
  if (!response) return []
  const page = await body(response)
  const data = isRecord(page) ? page.data : undefined
  if (!Array.isArray(data) || !data.every(isTimelineEntry)) throw new ApiError('contract')
  return data
}

/** Cancels an order with a reason. A 409 or a 404 means the order changed meanwhile. */
export async function cancelOrder(id: string, reason: string): Promise<CancelResult> {
  const response = await call(`/api/v1/orders/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  })
  if (!response || response.status === 409) return { kind: 'conflict' }
  const order = await body(response)
  if (!isOrderDetail(order)) throw new ApiError('contract')
  return { kind: 'done', order }
}
