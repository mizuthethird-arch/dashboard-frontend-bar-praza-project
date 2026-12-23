// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { openPage } from '../../../test/content-page-harness'

import { json, list, refusal, sentWith, stubChannelsApi } from '../../../test/channels-api'
import { ReviewsPage } from './ReviewsPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const RATING = {
  id: 'f1',
  order_number: 58,
  rating: 5,
  comment: 'Riquísimo',
  created_at: '2026-12-20T21:00:00.000Z',
  review_request: null,
}
const page = (items: unknown[], next: string | null = null) => json({ items, next_cursor: next })
const ASK = 'Pedir reseña del pedido #58'

describe('ReviewsPage', () => {
  it('asks for a Google review after a good rating', async () => {
    const fetcher = stubChannelsApi({
      'GET /feedback': page([
        RATING,
        { ...RATING, id: 'f2', order_number: 59, rating: 3, comment: null },
        { ...RATING, id: 'f3', order_number: 60, review_request: 'sent' },
        { ...RATING, id: 'f4', order_number: 61, review_request: 'failed' },
      ]),
      'POST /review-requests/send': json({ feedback_id: 'f1', status: 'pending', sent_at: null }),
    })
    openPage(<ReviewsPage />)
    expect(await screen.findByRole('button', { name: ASK })).toBeTruthy()
    expect(screen.getAllByText('«Riquísimo»').length).toBe(3)
    expect(screen.queryByRole('button', { name: 'Pedir reseña del pedido #59' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir reseña del pedido #60' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Pedir reseña del pedido #61' })).toBeTruthy()
    press(ASK)
    press('Cancelar')
    press(ASK)
    press('Enviar')
    expect(await screen.findByText('Reseña: enviando')).toBeTruthy()
    expect(sentWith(fetcher, 'POST')).toEqual([
      { path: '/review-requests/send', body: { feedback_id: 'f1' } },
    ])
  })

  it.each([
    [refusal(409, 'no_consent'), 'Este cliente no acepta mensajes del bar.'],
    [refusal(409, 'already_requested'), 'Ya se le pidió una reseña en los últimos 90 días.'],
    [json({}), ''],
  ])('says why a review cannot be asked', async (answer, words) => {
    stubChannelsApi({ 'GET /feedback': page([RATING]), 'POST /review-requests/send': answer })
    openPage(<ReviewsPage />)
    await screen.findByRole('button', { name: ASK })
    press(ASK)
    press('Enviar')
    expect((await screen.findByRole('alert')).textContent).toContain(words)
  })

  it('loads more ratings', async () => {
    stubChannelsApi({
      'GET /feedback': page([RATING], 'a b'),
      'GET /feedback?cursor=a%20b': page([{ ...RATING, id: 'f9', order_number: 12 }]),
    })
    openPage(<ReviewsPage />)
    await screen.findByText('#58')
    press('Ver más')
    expect(await screen.findByText('#12')).toBeTruthy()
    expect(screen.getByText('#58')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ver más' })).toBeNull()
  })

  it('cannot ask without the permission or with the feature off', async () => {
    const old = { ...RATING, review_request: undefined }
    stubChannelsApi({ 'GET /feedback': page([old]) })
    openPage(<ReviewsPage />, ['reports.view'])
    await screen.findByText('#58')
    expect(screen.queryByRole('button', { name: ASK })).toBeNull()
    cleanup()
    stubChannelsApi({
      'GET /feedback': page([RATING]),
      'GET /feature-flags': list({ key: 'growth.review_requests', enabled: false }),
    })
    openPage(<ReviewsPage />)
    await screen.findByText('#58')
    expect(screen.queryByRole('button', { name: ASK })).toBeNull()
  })

  it('has words for no ratings, and for an answer that breaks the contract', async () => {
    stubChannelsApi({ 'GET /feedback': page([]) })
    openPage(<ReviewsPage />)
    expect(await screen.findByText(/^Aún no hay valoraciones/)).toBeTruthy()
    cleanup()
    stubChannelsApi({ 'GET /feedback': json('nope') })
    openPage(<ReviewsPage />)
    expect(await screen.findByText(/No se pudo cargar/)).toBeTruthy()
  })
})
