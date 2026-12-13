// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  BILL,
  COMP,
  ORDER_ID,
  ORDER_PAYMENTS,
  PAYMENT,
  REFUND,
  SPLIT,
  stubBillApi,
} from '../../../test/bill-api'
import {
  cancelSplit,
  createSplit,
  giveComp,
  loadBill,
  loadPayments,
  payBill,
  refundPayment,
} from './bill-api'

afterEach(() => vi.unstubAllGlobals())

const BASE = `/api/v1/orders/${ORDER_ID}`
const refusal = (status: number, code: string) =>
  json({ error: { code, message: 'texto del servidor' } }, status)

function sent(fetcher: ReturnType<typeof stubBillApi>, call = 0) {
  const [url, init] = fetcher.mock.calls[call] as [string, RequestInit]
  return { url, init, body: JSON.parse(String(init.body ?? 'null')) as unknown }
}

describe('loadBill', () => {
  it('reads the bill without caching it', async () => {
    const fetcher = stubBillApi()
    expect(await loadBill(ORDER_ID)).toEqual(BILL)
    expect(sent(fetcher).init.cache).toBe('no-store')
  })

  it('reads the open split of a bill', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, split: SPLIT }) })
    expect((await loadBill(ORDER_ID)).split?.parts).toHaveLength(2)
  })

  it('refuses a body that is not a bill', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, due_cents: '0' }) })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, items: [{ id: 1 }] }) })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
    stubBillApi({ [`GET ${BASE}/bill`]: json({ ...BILL, split: { id: 'x' } }) })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('turns 401, 403, 404, 503 and a network failure into their errors', async () => {
    stubBillApi({ [`GET ${BASE}/bill`]: json({}, 401) })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'unauthorized' })
    stubBillApi({ [`GET ${BASE}/bill`]: json({}, 403) })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'forbidden' })
    stubBillApi({ [`GET ${BASE}/bill`]: refusal(404, 'not_found') })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'server' })
    stubBillApi({ [`GET ${BASE}/bill`]: refusal(503, 'order_total_unavailable') })
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadBill(ORDER_ID)).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('createSplit', () => {
  it('sends the request with an Idempotency-Key and gives the split', async () => {
    const fetcher = stubBillApi()
    const result = await createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'key-1')
    expect(result).toEqual({ kind: 'done', value: SPLIT })
    const { init, body } = sent(fetcher)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-1')
    expect(body).toEqual({ mode: 'equal', people: 2 })
  })

  it('gives the code of a refusal and never the server text', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: refusal(409, 'split_in_progress') })
    expect(await createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'k')).toEqual({
      kind: 'refused',
      code: 'split_in_progress',
    })
  })

  it('gives validation_error for a 422 or 400 without a readable code', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: () => new Response('boom', { status: 422 }) })
    expect(await createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'k')).toEqual({
      kind: 'refused',
      code: 'validation_error',
    })
  })

  it('refuses a split body that does not follow the contract', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: json({ id: 'x' }, 201) })
    await expect(createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'k')).rejects.toMatchObject({
      kind: 'contract',
    })
  })

  it('turns a 401 and a 500 into their errors', async () => {
    stubBillApi({ [`POST ${BASE}/split`]: json({}, 401) })
    await expect(createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'k')).rejects.toMatchObject({
      kind: 'unauthorized',
    })
    stubBillApi({ [`POST ${BASE}/split`]: json({}, 500) })
    await expect(createSplit(ORDER_ID, { mode: 'equal', people: 2 }, 'k')).rejects.toMatchObject({
      kind: 'server',
    })
  })
})

describe('cancelSplit', () => {
  it('cancels the open split', async () => {
    const fetcher = stubBillApi()
    expect(await cancelSplit(ORDER_ID)).toEqual({ kind: 'done', value: null })
    expect(sent(fetcher).init.method).toBe('DELETE')
  })

  it('gives the code when a part is already paid', async () => {
    stubBillApi({ [`DELETE ${BASE}/split`]: refusal(409, 'split_in_progress') })
    expect(await cancelSplit(ORDER_ID)).toEqual({ kind: 'refused', code: 'split_in_progress' })
  })

  it('treats a missing split as refused', async () => {
    stubBillApi({ [`DELETE ${BASE}/split`]: refusal(404, 'not_found') })
    expect(await cancelSplit(ORDER_ID)).toEqual({ kind: 'refused', code: 'not_found' })
  })
})

describe('payBill', () => {
  it('records a cash payment of a part with what was handed over', async () => {
    const fetcher = stubBillApi()
    const result = await payBill(
      ORDER_ID,
      { method: 'cash', amount_cents: 1375, tendered_cents: 2000, split_part_id: 'd1' },
      'key-2',
    )
    expect(result).toEqual({ kind: 'done', value: PAYMENT })
    expect(sent(fetcher).body).toEqual({
      method: 'cash',
      amount_cents: 1375,
      tendered_cents: 2000,
      split_part_id: 'd1',
    })
  })

  it('gives the code of a refusal', async () => {
    stubBillApi({ [`POST ${BASE}/payments`]: refusal(409, 'part_paid') })
    expect(await payBill(ORDER_ID, { method: 'card_terminal', amount_cents: 1375 }, 'k')).toEqual({
      kind: 'refused',
      code: 'part_paid',
    })
  })

  it('refuses a payment body that does not follow the contract', async () => {
    stubBillApi({ [`POST ${BASE}/payments`]: json({ id: 'x' }, 201) })
    await expect(
      payBill(ORDER_ID, { method: 'card_terminal', amount_cents: 1 }, 'k'),
    ).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('giveComp', () => {
  it('sends the comp and gives it back', async () => {
    const fetcher = stubBillApi()
    const result = await giveComp(
      ORDER_ID,
      { kind: 'amount', amount_cents: 500, reason: 'staff' },
      'key-3',
    )
    expect(result).toEqual({ kind: 'done', value: COMP })
    expect(sent(fetcher).body).toEqual({ kind: 'amount', amount_cents: 500, reason: 'staff' })
  })

  it('gives the code when a split is open or the amount is too high', async () => {
    stubBillApi({ [`POST ${BASE}/comps`]: refusal(409, 'split_open') })
    expect(
      await giveComp(ORDER_ID, { kind: 'percent', percent: 10, reason: 'staff' }, 'k'),
    ).toEqual({ kind: 'refused', code: 'split_open' })
  })

  it('turns a 403 into the forbidden error', async () => {
    stubBillApi({ [`POST ${BASE}/comps`]: json({}, 403) })
    await expect(
      giveComp(ORDER_ID, { kind: 'percent', percent: 10, reason: 'staff' }, 'k'),
    ).rejects.toMatchObject({ kind: 'forbidden' })
  })

  it('refuses a comp body that does not follow the contract', async () => {
    stubBillApi({ [`POST ${BASE}/comps`]: json({ id: 'x' }, 201) })
    await expect(
      giveComp(ORDER_ID, { kind: 'percent', percent: 10, reason: 'staff' }, 'k'),
    ).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('loadPayments', () => {
  it('reads the payments of the order without caching them', async () => {
    const fetcher = stubBillApi()
    expect(await loadPayments(ORDER_ID)).toEqual(ORDER_PAYMENTS)
    expect(sent(fetcher).url).toBe(`${BASE}/payments`)
    expect(sent(fetcher).init.cache).toBe('no-store')
  })

  it('refuses a body that does not follow the contract', async () => {
    stubBillApi({ [`GET ${BASE}/payments`]: json({ ...ORDER_PAYMENTS, refunded_cents: '0' }) })
    await expect(loadPayments(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
    stubBillApi({ [`GET ${BASE}/payments`]: json({ ...ORDER_PAYMENTS, items: [{ id: 'x' }] }) })
    await expect(loadPayments(ORDER_ID)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('turns 401 and 403 into their errors', async () => {
    stubBillApi({ [`GET ${BASE}/payments`]: json({}, 401) })
    await expect(loadPayments(ORDER_ID)).rejects.toMatchObject({ kind: 'unauthorized' })
    stubBillApi({ [`GET ${BASE}/payments`]: json({}, 403) })
    await expect(loadPayments(ORDER_ID)).rejects.toMatchObject({ kind: 'forbidden' })
  })
})

describe('refundPayment', () => {
  const URL = `/api/v1/payments/${PAYMENT.id}/refunds`
  const request = { amount_cents: 500, reason: 'Plato frío' }

  it('sends the amount and the reason with an Idempotency-Key and gives the refund', async () => {
    const fetcher = stubBillApi()
    expect(await refundPayment(PAYMENT.id, request, 'key-9')).toEqual({
      kind: 'done',
      value: REFUND,
    })
    const { url, init, body } = sent(fetcher)
    expect(url).toBe(URL)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-9')
    expect(body).toEqual(request)
  })

  it.each([
    [403, 'reauth_required'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [422, 'validation_error'],
  ])('gives the code of a %i refusal: %s', async (status, code) => {
    stubBillApi({ [`POST ${URL}`]: refusal(status, code) })
    expect(await refundPayment(PAYMENT.id, request, 'k')).toEqual({ kind: 'refused', code })
  })

  it('refuses a refund body that does not follow the contract', async () => {
    stubBillApi({ [`POST ${URL}`]: json({ id: 'x' }, 201) })
    await expect(refundPayment(PAYMENT.id, request, 'k')).rejects.toMatchObject({
      kind: 'contract',
    })
  })

  it('turns a 401 and a 500 into their errors', async () => {
    stubBillApi({ [`POST ${URL}`]: json({}, 401) })
    await expect(refundPayment(PAYMENT.id, request, 'k')).rejects.toMatchObject({
      kind: 'unauthorized',
    })
    stubBillApi({ [`POST ${URL}`]: json({}, 500) })
    await expect(refundPayment(PAYMENT.id, request, 'k')).rejects.toMatchObject({ kind: 'server' })
  })
})
