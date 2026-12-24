import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain, hasList } from '../api/ask'
import { texts } from '../hours/hours-api'

export type NewPromo = {
  code: string
  kind: 'percent' | 'fixed'
  /** A percent, or cents. */
  value: number
  min_basket_cents: number
  starts_at: string | null
  ends_at: string | null
  max_redemptions: number | null
  per_customer_limit: number | null
}
export type Promo = NewPromo & { id: string; redemptions: number }

const PROMOS = '/api/v1/promotions'

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string'
const isNumberOrNull = (value: unknown) => value === null || typeof value === 'number'

const isPromo = (row: unknown): row is Promo =>
  isRecord(row) &&
  texts(row, 'id', 'code') &&
  (row.kind === 'percent' || row.kind === 'fixed') &&
  typeof row.value === 'number' &&
  typeof row.min_basket_cents === 'number' &&
  typeof row.redemptions === 'number' &&
  isTextOrNull(row.starts_at) &&
  isTextOrNull(row.ends_at) &&
  isNumberOrNull(row.max_redemptions) &&
  isNumberOrNull(row.per_customer_limit)

/** The discount codes with their uses, newest first. */
export const loadPromos = async () =>
  bodyOf(await ask(PROMOS), hasList('items', isPromo)).items as Promo[]

export async function createPromo(promo: NewPromo): Promise<Promo> {
  const answer = await ask(PROMOS, 'POST', promo)
  explain(answer, { code_taken: 'Ya hay un código con ese nombre.' })
  return bodyOf(answer, isPromo)
}
