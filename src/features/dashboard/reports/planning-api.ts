import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import type { Period } from './business-date'
import type { ProductSales } from './informes-api'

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

export type Forecast = {
  day: string
  generated_at: string | null
  weather: { rain_probability: number; temp_min_c: number; temp_max_c: number } | null
  matches: string[]
  items: ProductSales[]
}

const isDish = (row: unknown) =>
  isRecord(row) && typeof row.name === 'string' && typeof row.qty === 'number'

const isText = (value: unknown) => typeof value === 'string'

/** The margin of every dish of the menu, the worst first and the ones without a cost at the end. */
export async function loadMargins({ from, to }: Period): Promise<DishMargin[]> {
  const body = await callService(`/reports/margins?from=${from}&to=${to}`)
  if (!isRecord(body) || !Array.isArray(body.items) || !body.items.every(isDish)) {
    throw new ApiError('contract')
  }
  return body.items as DishMargin[]
}

/** The prep list of tomorrow. */
export async function loadForecast(): Promise<Forecast> {
  const body = await callService('/reports/forecast')
  if (
    !isRecord(body) ||
    typeof body.day !== 'string' ||
    !Array.isArray(body.matches) ||
    !Array.isArray(body.items) ||
    !body.items.every(isDish)
  ) {
    throw new ApiError('contract')
  }
  return body as Forecast
}

function teamsOf(body: unknown): string[] {
  if (!isRecord(body) || !Array.isArray(body.teams) || !body.teams.every(isText)) {
    throw new ApiError('contract')
  }
  return body.teams as string[]
}

export const loadTeams = async () => teamsOf(await callService('/fixture-feeds'))

export const saveTeams = async (teams: string[]) =>
  teamsOf(await callService('/fixture-feeds', { method: 'PUT', body: { teams } }))
