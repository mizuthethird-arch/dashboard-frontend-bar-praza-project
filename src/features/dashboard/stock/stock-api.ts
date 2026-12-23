import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import type { StockUnit } from './quantity'

export type StockItem = {
  id: string
  name: string
  unit: StockUnit
  on_hand_milli: number
  min_level_milli: number
  below_min: boolean
  tracking: boolean
  supplier_id: string | null
  barcode: string | null
  used_in: string[]
  /** How much of the item each size of a dish takes. */
  portions: { dish: string; quantities_milli: number[] }[]
  archived_at: string | null
  updated_at: string
}

export type NewStockItem = {
  name: string
  unit: StockUnit
  min_level_milli: number
  tracking: boolean
  supplier_id: string | null
}

export type StockItemChange = Partial<NewStockItem> & {
  archived?: boolean
  barcode?: string | null
}

export type Supplier = {
  id: string
  name: string
  phone: string | null
  email: string | null
  notes: string | null
  created_at: string
}

export type NewSupplier = { name: string; phone?: string; email?: string; notes?: string }

const CONFLICTS = ['duplicate_name', 'unit_locked', 'duplicate_barcode'] as const
export type Conflict = (typeof CONFLICTS)[number]

const isConflict = (value: unknown): value is Conflict => CONFLICTS.includes(value as Conflict)

async function call(path: string, method = 'GET', body?: object): Promise<unknown> {
  const response = await attempt(`/api/v1${path}`, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 400) throw new ApiError('invalid')
  if (response.status === 409) {
    const answer: unknown = await response.json().catch(() => undefined)
    const code = isRecord(answer) && isRecord(answer.error) ? answer.error.code : undefined
    if (isConflict(code)) return code
  }
  if (!response.ok) throw errorForStatus(response.status)
  return response.json()
}

function isItem(row: unknown): row is StockItem {
  return (
    isRecord(row) &&
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    (row.unit === 'g' || row.unit === 'ml' || row.unit === 'unit') &&
    typeof row.on_hand_milli === 'number' &&
    typeof row.min_level_milli === 'number' &&
    Array.isArray(row.used_in) &&
    Array.isArray(row.portions)
  )
}

function isSupplier(row: unknown): row is Supplier {
  return isRecord(row) && typeof row.id === 'string' && typeof row.name === 'string'
}

function listOf<T>(body: unknown, check: (row: unknown) => row is T): T[] {
  const items = isRecord(body) ? body.items : undefined
  if (!Array.isArray(items) || !items.every(check)) throw new ApiError('contract')
  return items
}

function oneOf<T>(body: unknown, check: (row: unknown) => row is T): T | Conflict {
  if (isConflict(body)) return body
  if (!check(body)) throw new ApiError('contract')
  return body
}

export async function loadStock(): Promise<StockItem[]> {
  return listOf(await call('/stock'), isItem)
}

export async function loadSuppliers(): Promise<Supplier[]> {
  return listOf(await call('/suppliers'), isSupplier)
}

/** Creates a stock item; answers the conflict code when the name is already used. */
export async function createItem(item: NewStockItem): Promise<StockItem | Conflict> {
  return oneOf(await call('/stock/items', 'POST', item), isItem)
}

/** Changes the fields sent; answers the conflict code for a name in use or a locked unit. */
export async function changeItem(
  id: string,
  change: StockItemChange,
): Promise<StockItem | Conflict> {
  return oneOf(await call(`/stock/items/${encodeURIComponent(id)}`, 'PATCH', change), isItem)
}

export async function createSupplier(supplier: NewSupplier): Promise<Supplier | Conflict> {
  return oneOf(await call('/suppliers', 'POST', supplier), isSupplier)
}
