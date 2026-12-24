import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'
import { hasList } from '../api/ask'
import { texts } from '../hours/hours-api'

export type GiftCard = {
  id: string
  last4: string
  amount_cents: number
  balance_cents: number
  recipient_email: string | null
  expires_at: string
  status: 'pending' | 'active' | 'spent' | 'expired'
}
export type GiftCardUse = {
  id: string
  last4: string
  order_id: string
  amount_cents: number
  created_at: string
}
type Total = { count: number; amount_cents: number }
export type GiftCardBoard = {
  live_balance_cents: number
  sold_month: Total
  redeemed_month: Total
  items: GiftCard[]
  redemptions: GiftCardUse[]
}
export type Movement = {
  id: string
  kind: 'issue' | 'redeem' | 'refund'
  amount_cents: number
  order_id: string | null
  created_at: string
}
export type GiftCardIssue = {
  amount_cents: number
  paid_with: 'cash' | 'card_terminal'
  recipient_email?: string
  message?: string
}

const isTotal = (value: unknown) =>
  isRecord(value) && typeof value.count === 'number' && typeof value.amount_cents === 'number'

const isCard = (row: unknown): row is GiftCard =>
  isRecord(row) &&
  texts(row, 'id', 'last4', 'expires_at', 'status') &&
  typeof row.amount_cents === 'number' &&
  typeof row.balance_cents === 'number'

const isUse = (row: unknown): row is GiftCardUse =>
  isRecord(row) &&
  texts(row, 'id', 'last4', 'order_id', 'created_at') &&
  typeof row.amount_cents === 'number'

const isMovement = (row: unknown): row is Movement =>
  isRecord(row) && texts(row, 'id', 'kind', 'created_at') && typeof row.amount_cents === 'number'

/** The cards, newest first, with the totals of the month and the last redemptions. */
export async function loadGiftCards(): Promise<GiftCardBoard> {
  const body = await callService('/gift-cards')
  if (
    !hasList('items', isCard)(body) ||
    !hasList('redemptions', isUse)(body) ||
    typeof body.live_balance_cents !== 'number' ||
    !isTotal(body.sold_month) ||
    !isTotal(body.redeemed_month)
  ) {
    throw new ApiError('contract')
  }
  return body as GiftCardBoard
}

export async function loadMovements(id: string): Promise<Movement[]> {
  const body = await callService(`/gift-cards/${encodeURIComponent(id)}/movements`)
  if (!hasList('items', isMovement)(body)) throw new ApiError('contract')
  return body.items as Movement[]
}

/** Pays an order with a card: what is left on it, or what is left to pay if that is less. */
export const redeemGiftCard = (orderId: string, code: string) =>
  callService('/gift-cards/redeem', { method: 'POST', body: { code, order_id: orderId } })

/** Sells a card at the bar. Answers its code, which is not shown again. */
export async function issueGiftCard(input: GiftCardIssue, idempotencyKey: string): Promise<string> {
  const body = await callService('/gift-cards/issue', {
    method: 'POST',
    body: input,
    idempotencyKey,
  })
  if (!isRecord(body) || typeof body.code !== 'string') throw new ApiError('contract')
  return body.code
}
