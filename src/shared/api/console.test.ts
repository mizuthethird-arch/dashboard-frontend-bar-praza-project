// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './errors'
import { loadBoard, moveOrder } from './console'

const CARD = {
  id: 'o1',
  number: '44',
  channel: 'app',
  status: 'new',
  customer_name: 'Pablo',
  is_asap: false,
  pickup_at: '2026-12-11T20:35:00.000Z',
  placed_at: '2026-12-11T20:30:00.000Z',
  total_cents: 1600,
  minutes_waiting: 2,
  late: false,
  table_label: null,
  lines: [{ name: 'Pimientos de Padrón', qty: 2, note: null }],
}

const BOARD = { business_date: '2026-12-11', new: [CARD], preparing: [], ready: [] }

function answer(response: Response | Error) {
  const fetcher = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  document.cookie = 'bp_csrf=; max-age=0'
})

describe('loadBoard', () => {
  it('reads the three columns of GET /console/orders', async () => {
    const fetcher = answer(json(BOARD))

    expect(await loadBoard()).toEqual(BOARD)
    expect((fetcher.mock.calls[0] as unknown as [string])[0]).toBe('/api/v1/console/orders')
  })

  it('keeps the table of an order placed from one', async () => {
    const atTable = { ...CARD, channel: 'table', table_label: '4' }
    answer(json({ ...BOARD, new: [atTable] }))

    expect((await loadBoard()).new[0].table_label).toBe('4')
  })

  it('refuses a body without the three columns', async () => {
    answer(json({ business_date: '2026-12-11', new: [] }))

    await expect(loadBoard()).rejects.toEqual(new ApiError('contract'))
  })

  it('refuses a card with a broken line', async () => {
    answer(json({ ...BOARD, new: [{ ...CARD, lines: [{ name: 'Pan' }] }] }))

    await expect(loadBoard()).rejects.toEqual(new ApiError('contract'))
  })

  it('refuses a card with an unknown status', async () => {
    answer(json({ ...BOARD, ready: [{ ...CARD, status: 'collected' }] }))

    await expect(loadBoard()).rejects.toEqual(new ApiError('contract'))
  })

  it('refuses a body that is not an object', async () => {
    answer(json(null))

    await expect(loadBoard()).rejects.toEqual(new ApiError('contract'))
  })

  it('turns a 403 into a forbidden error', async () => {
    answer(json({}, 403))

    await expect(loadBoard()).rejects.toEqual(new ApiError('forbidden'))
  })

  it('turns a dropped connection into a network error', async () => {
    answer(new TypeError('offline'))

    await expect(loadBoard()).rejects.toEqual(new ApiError('network'))
  })
})

describe('moveOrder', () => {
  it('posts the next status with an idempotency key and the CSRF token', async () => {
    document.cookie = 'bp_csrf=token-1'
    const fetcher = answer(json({}))

    expect(await moveOrder('o 1', 'preparing', 'key-1')).toBe('moved')
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/orders/o%201/status')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ to: 'preparing' }))
    expect(init.headers).toMatchObject({
      'Idempotency-Key': 'key-1',
      'X-CSRF-Token': 'token-1',
      'Content-Type': 'application/json',
    })
  })

  it('answers conflict when another device moved the order first', async () => {
    document.cookie = 'bp_csrf=token-1'
    answer(json({ error: { code: 'invalid_transition' } }, 409))

    expect(await moveOrder('o1', 'ready', 'key-2')).toBe('conflict')
  })

  it('throws the error of any other refusal', async () => {
    document.cookie = 'bp_csrf=token-1'
    answer(json({}, 500))

    await expect(moveOrder('o1', 'ready', 'key-3')).rejects.toEqual(new ApiError('server'))
  })

  it('throws a network error when the API cannot be reached', async () => {
    document.cookie = 'bp_csrf=token-1'
    answer(new TypeError('offline'))

    await expect(moveOrder('o1', 'collected', 'key-4')).rejects.toEqual(new ApiError('network'))
  })
})
