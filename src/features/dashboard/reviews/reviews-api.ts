import { listOf } from '../../../shared/api/answers'
import { ApiError } from '../../../shared/api/errors'
import { callService } from '../../../shared/api/service-call'
import { isRecord } from '../../auth/device'

export type ReviewStatus = 'pending' | 'sent' | 'no_consent' | 'failed'

export type Rating = {
  id: string
  order_number: number
  rating: number
  comment: string | null
  created_at: string
  review_request?: ReviewStatus | null
}

export type RatingPage = { items: Rating[]; next_cursor: string | null }

const isRating = (row: unknown): row is Rating =>
  isRecord(row) &&
  typeof row.id === 'string' &&
  typeof row.order_number === 'number' &&
  typeof row.rating === 'number' &&
  typeof row.created_at === 'string'

export async function loadRatings(cursor: string | null): Promise<RatingPage> {
  const body = await callService(
    `/feedback${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  )
  const next = isRecord(body) ? body.next_cursor : null
  return { items: listOf(body, isRating), next_cursor: typeof next === 'string' ? next : null }
}

/** Asks for a Google review after a rating and answers how it went. */
export async function askForReview(feedbackId: string): Promise<ReviewStatus> {
  const body = await callService('/review-requests/send', {
    method: 'POST',
    body: { feedback_id: feedbackId },
  })
  if (!isRecord(body) || typeof body.status !== 'string') throw new ApiError('contract')
  return body.status as ReviewStatus
}
