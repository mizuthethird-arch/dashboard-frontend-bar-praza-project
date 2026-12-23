import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import type { StockUnit } from '../stock/quantity'

export type ForecastDay = {
  day: string
  qty: number
  weather: { rain_probability: number; temp_min_c: number; temp_max_c: number } | null
  matches: string[]
}

export type PrepItem = {
  variant_id: string
  name: string
  qty: number
  /** The portions of a busy day. */
  high_qty: number
  /** The portions the stock is enough for. Null when it is not known. */
  stock_qty: number | null
  missing: { name: string; unit: StockUnit; quantity_milli: number } | null
}

export type Forecast = {
  generated_at: string | null
  week: ForecastDay[]
  /** Tomorrow. */
  day: string
  items: PrepItem[]
}

export const COMPETITIONS = ['LaLiga EA Sports', 'LaLiga Hypermotion', 'Primera Federación']

export type FixtureFeeds = {
  teams: string[]
  competition: string | null
  draft_events: boolean
}

const isDay = (row: unknown) =>
  isRecord(row) &&
  typeof row.day === 'string' &&
  typeof row.qty === 'number' &&
  Array.isArray(row.matches)

const isItem = (row: unknown) =>
  isRecord(row) &&
  typeof row.name === 'string' &&
  typeof row.qty === 'number' &&
  typeof row.high_qty === 'number'

function forecastOf(body: unknown): Forecast {
  if (
    !isRecord(body) ||
    typeof body.day !== 'string' ||
    !Array.isArray(body.week) ||
    !body.week.every(isDay) ||
    !Array.isArray(body.items) ||
    !body.items.every(isItem)
  ) {
    throw new ApiError('contract')
  }
  return body as Forecast
}

/** The week of tomorrow and the prep list of tomorrow. */
export const loadForecast = async () => forecastOf(await callService('/forecast'))

export const recalculateForecast = async () =>
  forecastOf(await callService('/forecast/recalculate', { method: 'POST' }))

function feedsOf(body: unknown): FixtureFeeds {
  if (
    !isRecord(body) ||
    !Array.isArray(body.teams) ||
    !body.teams.every((team) => typeof team === 'string') ||
    typeof body.draft_events !== 'boolean'
  ) {
    throw new ApiError('contract')
  }
  return body as FixtureFeeds
}

export const loadFeeds = async () => feedsOf(await callService('/fixture-feeds'))

export const saveFeeds = async (feeds: FixtureFeeds) =>
  feedsOf(await callService('/fixture-feeds', { method: 'PUT', body: feeds }))
