import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import type { Period } from './business-date'

export type DishMargin = {
  variant_id: string
  name: string
  price_cents: number
  net_price_cents: number
  cost_cents: number | null
  margin_cents: number | null
  margin_bp: number | null
  qty: number
  total_margin_cents: number | null
}

const isDish = (row: unknown) =>
  isRecord(row) && typeof row.name === 'string' && typeof row.qty === 'number'

/** The margin of every dish of the menu, the worst first and the ones without a cost at the end. */
export async function loadMargins({ from, to }: Period): Promise<DishMargin[]> {
  const body = await callService(`/reports/margins?from=${from}&to=${to}`)
  if (!isRecord(body) || !Array.isArray(body.items) || !body.items.every(isDish)) {
    throw new ApiError('contract')
  }
  return body.items as DishMargin[]
}
