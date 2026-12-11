// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { DETAIL, LIST_URL, ORDER_ID, ROW, stubOrdersApi } from '../../../test/orders-api'
import { cancelOrder, listPath, loadOrder, loadOrders, loadTimeline } from './orders-api'

afterEach(() => vi.unstubAllGlobals())

const query = { period: 'today', q: '', cursor: null } as const

describe('listPath', () => {
  it('asks for one page of the period and leaves out empty filters', () => {
    expect(listPath(query)).toBe(LIST_URL)
  })

  it('adds the trimmed search and the cursor, encoded', () => {
    expect(listPath({ period: 'last_7_days', q: ' 45 & co ', cursor: 'a/b' })).toBe(
      '/api/v1/orders?period=last_7_days&limit=25&q=45+%26+co&cursor=a%2Fb',
    )
  })
})

describe('loadOrders', () => {
  it('reads the rows and the next cursor', async () => {
    stubOrdersApi()
    const page = await loadOrders(query)
    expect(page.items.map((item) => item.number)).toEqual(['45', '44'])
    expect(page.next_cursor).toBe('page2')
  })

  it('has no next page when the cursor is missing', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({ data: [] }) })
    expect(await loadOrders(query)).toEqual({ items: [], next_cursor: null })
  })

  it('refuses a body that is not the order list', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({ data: [{ ...ROW, total_cents: '1' }] }) })
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'contract' })
    stubOrdersApi({ [`GET ${LIST_URL}`]: json([]) })
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('refuses a missing list route as a broken contract', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: () => new Response(null, { status: 404 }) })
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('turns 401, 403 and a network failure into their errors', async () => {
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({}, 401) })
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'unauthorized' })
    stubOrdersApi({ [`GET ${LIST_URL}`]: json({}, 403) })
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'forbidden' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadOrders(query)).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('loadOrder', () => {
  it('reads one order with its lines and notes', async () => {
    stubOrdersApi()
    const order = await loadOrder(ORDER_ID)
    expect(order?.items[0]?.note).toBe('sin pimentón')
  })

  it('is null for an order that does not exist and refuses a broken body', async () => {
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}`]: json({ ...DETAIL, items: null }) })
    await expect(loadOrder(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
    stubOrdersApi()
    expect(await loadOrder('missing')).toBeNull()
  })

  it('refuses an answer that is not JSON', async () => {
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}`]: () => new Response('<html>') })
    await expect(loadOrder(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('encodes the id in the path', async () => {
    const fetcher = stubOrdersApi()
    await loadOrder('a/b')
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/orders/a%2Fb')
  })
})

describe('loadTimeline', () => {
  it('reads the status changes with person and device', async () => {
    stubOrdersApi()
    const entries = await loadTimeline(ORDER_ID)
    expect(entries[1]).toMatchObject({ to_status: 'preparing', staff_name: 'Iago' })
  })

  it('is empty for a missing order and refuses a broken body', async () => {
    stubOrdersApi()
    expect(await loadTimeline('missing')).toEqual([])
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}/timeline`]: json({ data: [{ at: 1 }] }) })
    await expect(loadTimeline(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
    stubOrdersApi({ [`GET /api/v1/orders/${ORDER_ID}/timeline`]: json([]) })
    await expect(loadTimeline(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('cancelOrder', () => {
  it('sends the reason with the CSRF token and returns the cancelled order', async () => {
    const fetcher = stubOrdersApi()
    const result = await cancelOrder(ORDER_ID, 'Cliente no vino')
    expect(result).toMatchObject({ kind: 'done', order: { status: 'cancelled' } })
    const init = fetcher.mock.calls[0]?.[1] as RequestInit
    expect(init.body).toBe(JSON.stringify({ reason: 'Cliente no vino' }))
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('test')
  })

  it('reports a conflict when the order changed meanwhile', async () => {
    stubOrdersApi({
      [`POST /api/v1/orders/${ORDER_ID}/cancel`]: json(
        { error: { code: 'invalid_transition' } },
        409,
      ),
    })
    expect(await cancelOrder(ORDER_ID, 'x')).toEqual({ kind: 'conflict' })
  })

  it('reports an order that no longer exists as a conflict', async () => {
    stubOrdersApi()
    expect(await cancelOrder('missing', 'x')).toEqual({ kind: 'conflict' })
  })

  it('throws on a refusal or a failure', async () => {
    stubOrdersApi({ [`POST /api/v1/orders/${ORDER_ID}/cancel`]: json({}, 403) })
    await expect(cancelOrder(ORDER_ID, 'x')).rejects.toMatchObject({ kind: 'forbidden' })
    stubOrdersApi({ [`POST /api/v1/orders/${ORDER_ID}/cancel`]: json({}, 500) })
    await expect(cancelOrder(ORDER_ID, 'x')).rejects.toMatchObject({ kind: 'server' })
    stubOrdersApi({ [`POST /api/v1/orders/${ORDER_ID}/cancel`]: json([]) })
    await expect(cancelOrder(ORDER_ID, 'x')).rejects.toMatchObject({ kind: 'contract' })
  })
})
