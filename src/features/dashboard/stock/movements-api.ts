import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { StockItem } from './stock-api'

export type MovementKind = 'in' | 'waste' | 'count'

export type StockMovement = {
  id: string
  stock_item_id: string
  kind: MovementKind
  delta_milli: number
  on_hand_after_milli: number
  note: string | null
  staff_id: string
  staff_name: string
  created_at: string
}

export type MovementPage = { movements: StockMovement[]; next_cursor: string | null }

export type NewMovement = {
  stock_item_id: string
  kind: MovementKind
  quantity_milli: number
  note: string | null
}

/** from and to are YYYY-MM-DD days in the bar's time, both included. */
export type MovementFilter = {
  stockItemId?: string
  kind?: MovementKind
  from?: string
  to?: string
}

export type MovementConflict = 'item_archived' | 'not_tracked'

function isMovement(row: unknown): row is StockMovement {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.stock_item_id === 'string' &&
    (row.kind === 'in' || row.kind === 'waste' || row.kind === 'count') &&
    typeof row.delta_milli === 'number' &&
    typeof row.on_hand_after_milli === 'number' &&
    typeof row.staff_name === 'string' &&
    typeof row.created_at === 'string'
  )
}

/** One page of the movement history, newest first, for the filters and after the cursor given. */
export async function loadMovements(
  filter: MovementFilter = {},
  cursor?: string,
): Promise<MovementPage> {
  const query = new URLSearchParams()
  if (filter.stockItemId) query.set('stock_item_id', filter.stockItemId)
  if (filter.kind) query.set('kind', filter.kind)
  if (filter.from) query.set('from', filter.from)
  if (filter.to) query.set('to', filter.to)
  if (cursor) query.set('cursor', cursor)
  const search = query.toString()
  const response = await attempt(`/api/v1/stock/movements${search ? `?${search}` : ''}`, {
    cache: 'no-store',
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (!response.ok) throw errorForStatus(response.status)
  const body: unknown = await response.json()
  if (
    !isRecord(body) ||
    !Array.isArray(body.movements) ||
    !body.movements.every(isMovement) ||
    !(typeof body.next_cursor === 'string' || body.next_cursor === null)
  ) {
    throw new ApiError('contract')
  }
  return { movements: body.movements, next_cursor: body.next_cursor }
}

/** Records an entrada, merma or recuento. The same key sends the same movement only once. */
export async function recordMovement(
  movement: NewMovement,
  key: string,
): Promise<{ movement: StockMovement; item: StockItem } | MovementConflict> {
  const response = await attempt('/api/v1/stock/movements', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(movement),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 400) throw new ApiError('invalid')
  const body: unknown = await response.json().catch(() => undefined)
  if (response.status === 409 && isRecord(body) && isRecord(body.error)) {
    const code = body.error.code
    if (code === 'item_archived' || code === 'not_tracked') return code
  }
  if (!response.ok) throw errorForStatus(response.status)
  if (!isRecord(body) || !isMovement(body.movement) || !isRecord(body.item)) {
    throw new ApiError('contract')
  }
  return { movement: body.movement, item: body.item as StockItem }
}
