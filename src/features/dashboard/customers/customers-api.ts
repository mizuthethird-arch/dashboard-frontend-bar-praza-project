import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

export type CustomerKind = 'account' | 'guest'

export type Customer = {
  id: string
  name: string | null
  kind: CustomerKind
  phone_masked: string | null
  email_masked: string | null
  orders_count: number
  last_order_at: string
}

export type CustomerPage = { items: Customer[]; next_cursor: string | null }

export type CustomerDetail = Customer & {
  first_order_at: string
  usual_items: { variant_id: string; name: string; qty: number }[]
}

export type CustomerQuery = { kind: CustomerKind | ''; q: string; cursor: string | null }

async function get(path: string): Promise<unknown> {
  const response = await attempt(`/api/v1${path}`, { cache: 'no-store' })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 404) return null
  if (!response.ok) throw errorForStatus(response.status)
  return response.json()
}

function isCustomer(row: unknown): row is Customer {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    (row.kind === 'account' || row.kind === 'guest') &&
    typeof row.orders_count === 'number' &&
    typeof row.last_order_at === 'string'
  )
}

/** The query string of the customer list, without empty filters. */
export function listPath(query: CustomerQuery): string {
  const params = new URLSearchParams()
  if (query.kind) params.set('kind', query.kind)
  if (query.q.trim()) params.set('q', query.q.trim())
  if (query.cursor) params.set('cursor', query.cursor)
  const text = params.toString()
  return text ? `/customers?${text}` : '/customers'
}

export async function loadCustomers(query: CustomerQuery): Promise<CustomerPage> {
  const body = await get(listPath(query))
  const items = isRecord(body) ? body.items : undefined
  if (!isRecord(body) || !Array.isArray(items) || !items.every(isCustomer)) {
    throw new ApiError('contract')
  }
  return { items, next_cursor: typeof body.next_cursor === 'string' ? body.next_cursor : null }
}

/** One customer, or null when they no longer exist. */
export async function loadCustomer(id: string): Promise<CustomerDetail | null> {
  const body = await get(`/customers/${encodeURIComponent(id)}`)
  if (body === null) return null
  if (!isCustomer(body) || !Array.isArray((body as Record<string, unknown>).usual_items)) {
    throw new ApiError('contract')
  }
  return body as unknown as CustomerDetail
}
