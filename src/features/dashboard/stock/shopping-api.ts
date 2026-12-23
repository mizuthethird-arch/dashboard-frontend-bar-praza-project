import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { StockUnit } from './quantity'

export type ShoppingLine = {
  stock_item_id: string
  name: string
  unit: StockUnit
  on_hand_milli: number
  min_level_milli: number
  quantity_milli: number
  bought: boolean
  supplier_id: string | null
  supplier_name: string | null
}

export type SharedLine = Pick<
  ShoppingLine,
  'name' | 'unit' | 'quantity_milli' | 'bought' | 'supplier_name'
>

export type ShoppingLinePatch = { quantity_milli?: number; bought?: boolean }

export type ShareLink = { token: string; expires_at: string }

const SHARE_TOKEN = /^[A-Za-z0-9_-]{1,128}$/

function isSharedLine(row: unknown): row is SharedLine {
  return (
    isRecord(row) &&
    typeof row.name === 'string' &&
    typeof row.unit === 'string' &&
    typeof row.quantity_milli === 'number' &&
    typeof row.bought === 'boolean' &&
    (row.supplier_name === null || typeof row.supplier_name === 'string')
  )
}

function isLine(row: unknown): row is ShoppingLine {
  if (!isSharedLine(row)) return false
  const line = row as Record<string, unknown>
  return (
    typeof line.stock_item_id === 'string' &&
    typeof line.on_hand_milli === 'number' &&
    typeof line.min_level_milli === 'number' &&
    (line.supplier_id === null || typeof line.supplier_id === 'string')
  )
}

function linesOf<T>(body: unknown, check: (row: unknown) => row is T): T[] {
  if (!isRecord(body) || !Array.isArray(body.lines) || !body.lines.every(check)) {
    throw new ApiError('contract')
  }
  return body.lines
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await attempt(url, { cache: 'no-store', ...init })
  if (!(response instanceof Response)) throw new ApiError('network')
  return response
}

/** The items under their minimum with the amount to buy and whether they are bought. */
export async function loadShoppingList(): Promise<ShoppingLine[]> {
  const response = await call('/api/v1/shopping-list')
  if (!response.ok) throw errorForStatus(response.status)
  return linesOf(await response.json(), isLine)
}

/** Ticks a line or changes its amount; gone when the item is no longer under its minimum. */
export async function changeShoppingLine(
  stockItemId: string,
  patch: ShoppingLinePatch,
): Promise<ShoppingLine | 'gone'> {
  const response = await call(`/api/v1/shopping-list/items/${stockItemId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (response.status === 404) return 'gone'
  if (response.status === 400) throw new ApiError('invalid')
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (!isLine(body)) throw new ApiError('contract')
  return body
}

/** Makes a read-only link to the list, valid 7 days. */
export async function shareShoppingList(): Promise<ShareLink> {
  const response = await call('/api/v1/shopping-list/share', { method: 'POST' })
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (!isRecord(body) || typeof body.token !== 'string' || typeof body.expires_at !== 'string') {
    throw new ApiError('contract')
  }
  return { token: body.token, expires_at: body.expires_at }
}

/** The list behind a share link, without sign-in. */
export async function loadSharedList(
  token: string,
): Promise<SharedLine[] | 'not_found' | 'expired'> {
  if (!SHARE_TOKEN.test(token)) return 'not_found'
  const response = await call(`/api/v1/share/${token}`)
  if (response.status === 404) return 'not_found'
  if (response.status === 410) return 'expired'
  if (!response.ok) throw errorForStatus(response.status)
  return linesOf(await response.json(), isSharedLine)
}
