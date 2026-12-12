// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { ENTRADA, MERMA, PULPO, sentBody, stubStockApi } from '../../../test/stock-api'
import { loadMovements, recordMovement } from './movements-api'

afterEach(() => vi.unstubAllGlobals())

const error = (code: string, status: number) => json({ error: { code, message: 'x' } }, status)
const input = {
  stock_item_id: PULPO.id,
  kind: 'in' as const,
  quantity_milli: 2_000_000,
  note: null,
}

describe('movements api', () => {
  it('loads a page of movements with filters and a cursor', async () => {
    const fetcher = stubStockApi({
      [`GET /api/v1/stock/movements?stock_item_id=${PULPO.id}&kind=in&cursor=abc`]: json({
        movements: [ENTRADA],
        next_cursor: 'def',
      }),
    })
    expect(await loadMovements()).toEqual({ movements: [ENTRADA, MERMA], next_cursor: null })
    const page = await loadMovements({ stockItemId: PULPO.id, kind: 'in' }, 'abc')
    expect(page).toEqual({ movements: [ENTRADA], next_cursor: 'def' })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('refuses a page that is not the contract', async () => {
    stubStockApi({
      'GET /api/v1/stock/movements': json({ movements: [{ id: 'x' }], next_cursor: null }),
    })
    await expect(loadMovements()).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ 'GET /api/v1/stock/movements': json({ movements: [] }) })
    await expect(loadMovements()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('records a movement with its Idempotency-Key and answers the item', async () => {
    const fetcher = stubStockApi()
    const result = await recordMovement(input, 'key-1')
    expect(result).toMatchObject({ movement: ENTRADA, item: { on_hand_milli: 3_200_000 } })
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/movements')).toEqual(input)
    const headers = fetcher.mock.calls.at(-1)?.[1]?.headers as Record<string, string>
    expect(headers['Idempotency-Key']).toBe('key-1')
  })

  it('answers the conflict code of an archived or untracked item', async () => {
    stubStockApi({ 'POST /api/v1/stock/movements': error('item_archived', 409) })
    expect(await recordMovement(input, 'k')).toBe('item_archived')
    stubStockApi({ 'POST /api/v1/stock/movements': error('not_tracked', 409) })
    expect(await recordMovement(input, 'k')).toBe('not_tracked')
  })

  it('turns 400, another 409, a gone item, a bad body and 401 into errors', async () => {
    stubStockApi({ 'POST /api/v1/stock/movements': error('validation_error', 400) })
    await expect(recordMovement(input, 'k')).rejects.toMatchObject({ kind: 'invalid' })
    stubStockApi({ 'POST /api/v1/stock/movements': error('other', 409) })
    await expect(recordMovement(input, 'k')).rejects.toBeTruthy()
    stubStockApi({ 'POST /api/v1/stock/movements': error('not_found', 404) })
    await expect(recordMovement(input, 'k')).rejects.toMatchObject({ kind: 'server' })
    stubStockApi({ 'POST /api/v1/stock/movements': json({ movement: {} }, 201) })
    await expect(recordMovement(input, 'k')).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ 'GET /api/v1/stock/movements': () => new Response(null, { status: 401 }) })
    await expect(loadMovements()).rejects.toMatchObject({ kind: 'unauthorized' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadMovements()).rejects.toMatchObject({ kind: 'network' })
  })
})
