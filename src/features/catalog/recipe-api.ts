import { ApiError, errorForStatus } from '../../shared/api/errors'
import { attempt } from '../../shared/api/http'
import { isRecord } from '../auth/device'
import type { StockUnit } from '../dashboard/stock/quantity'

export type RecipeLine = {
  variant_id: string
  stock_item_id: string
  name: string
  unit: StockUnit
  quantity_milli: number
}

export type RecipeLineInput = Pick<RecipeLine, 'variant_id' | 'stock_item_id' | 'quantity_milli'>

function isLine(row: unknown): row is RecipeLine {
  return (
    isRecord(row) &&
    typeof row.variant_id === 'string' &&
    typeof row.stock_item_id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.unit === 'string' &&
    typeof row.quantity_milli === 'number'
  )
}

function linesOf(body: unknown): RecipeLine[] {
  const lines = isRecord(body) ? body.lines : undefined
  if (!Array.isArray(lines) || !lines.every(isLine)) throw new ApiError('contract')
  return lines
}

async function call(productId: string, init: RequestInit): Promise<Response> {
  const response = await attempt(`/api/v1/products/${productId}/recipe`, {
    cache: 'no-store',
    ...init,
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  return response
}

/** The recipe of a dish, or null when the person cannot manage stock. */
export async function loadRecipe(productId: string): Promise<RecipeLine[] | null> {
  const response = await call(productId, {})
  if (response.status === 403) return null
  if (!response.ok) throw errorForStatus(response.status)
  return linesOf(await response.json())
}

/** Replaces the whole recipe; unknown_item when a stock item was archived meanwhile. */
export async function saveRecipe(
  productId: string,
  productName: string,
  lines: RecipeLineInput[],
): Promise<RecipeLine[] | 'unknown_item'> {
  const response = await call(productId, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product_name: productName, lines }),
  })
  if (response.status === 400) throw new ApiError('invalid')
  const body: unknown = await response.json().catch(() => undefined)
  if (response.status === 422 && isRecord(body) && isRecord(body.error)) {
    if (body.error.code === 'unknown_item') return 'unknown_item'
  }
  if (!response.ok) throw errorForStatus(response.status)
  return linesOf(body)
}
