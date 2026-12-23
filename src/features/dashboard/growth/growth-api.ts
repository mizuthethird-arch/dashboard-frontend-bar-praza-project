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
export type Review = {
  id: string
  order_number: number
  rating: number
  comment: string | null
  created_at: string
}
export type ReviewPage = { items: Review[]; next_cursor: string | null }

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

const isReview = (row: unknown): row is Review =>
  isRecord(row) &&
  texts(row, 'id', 'created_at') &&
  typeof row.order_number === 'number' &&
  typeof row.rating === 'number' &&
  isTextOrNull(row.comment)

const isReviewPage = (body: unknown): body is ReviewPage =>
  hasList('items', isReview)(body) && isTextOrNull(body.next_cursor)

/** The discount codes with their uses, newest first. */
export const loadPromos = async () =>
  bodyOf(await ask(PROMOS), hasList('items', isPromo)).items as Promo[]

export async function createPromo(promo: NewPromo): Promise<Promo> {
  const answer = await ask(PROMOS, 'POST', promo)
  explain(answer, { code_taken: 'Ya hay un código con ese nombre.' })
  return bodyOf(answer, isPromo)
}

/** One page of the ratings customers leave, newest first. */
export async function loadReviews(cursor: string | null): Promise<ReviewPage> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return bodyOf(await ask(`/api/v1/feedback${query}`), isReviewPage)
}
