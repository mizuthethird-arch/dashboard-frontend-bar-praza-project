// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  COUNT,
  COUNT_CLOSE,
  COUNT_LINES,
  PULPO,
  sentBody,
  stubStockApi,
} from '../../../test/stock-api'
import { closeCount, loadCurrentCount, saveCountLines, startCount } from './counts-api'

afterEach(() => vi.unstubAllGlobals())

const error = (code: string, status: number) => json({ error: { code, message: 'x' } }, status)

describe('counts api', () => {
  it('answers null without an open count and the count while one is open', async () => {
    stubStockApi()
    expect(await loadCurrentCount()).toBeNull()
    stubStockApi({ 'GET /api/v1/stock/counts/current': json(COUNT) })
    expect(await loadCurrentCount()).toEqual(COUNT)
  })

  it('refuses a count that is not the contract and passes other errors on', async () => {
    stubStockApi({ 'GET /api/v1/stock/counts/current': json({ id: 'x', lines: 'no' }) })
    await expect(loadCurrentCount()).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({
      'GET /api/v1/stock/counts/current': json({ ...COUNT, lines: [{ stock_item_id: 1 }] }),
    })
    await expect(loadCurrentCount()).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ 'GET /api/v1/stock/counts/current': error('forbidden', 403) })
    await expect(loadCurrentCount()).rejects.toMatchObject({ kind: 'forbidden' })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadCurrentCount()).rejects.toMatchObject({ kind: 'network' })
  })

  it('starts a count, or says another one is open', async () => {
    stubStockApi()
    expect(await startCount()).toEqual(COUNT)
    stubStockApi({ 'POST /api/v1/stock/counts': error('count_open', 409) })
    expect(await startCount()).toBe('count_open')
    stubStockApi({ 'POST /api/v1/stock/counts': error('x', 500) })
    await expect(startCount()).rejects.toMatchObject({ kind: 'server' })
  })

  it('saves counted lines in one batch, or says the count is closed', async () => {
    const fetcher = stubStockApi()
    const lines = [{ stock_item_id: PULPO.id, counted_milli: 1_000_000 }]
    expect(await saveCountLines(COUNT.id, lines)).toEqual(COUNT)
    expect(sentBody(fetcher, 'PUT', COUNT_LINES)).toEqual({ lines })
    stubStockApi({ [`PUT ${COUNT_LINES}`]: error('count_closed', 409) })
    expect(await saveCountLines(COUNT.id, lines)).toBe('count_closed')
    stubStockApi({ [`PUT ${COUNT_LINES}`]: error('validation_error', 400) })
    await expect(saveCountLines(COUNT.id, lines)).rejects.toMatchObject({ kind: 'invalid' })
  })

  it('closes a count skipping the uncounted lines, or says it is closed', async () => {
    const fetcher = stubStockApi()
    expect(await closeCount(COUNT.id)).toMatchObject({ status: 'closed' })
    expect(sentBody(fetcher, 'POST', COUNT_CLOSE)).toEqual({ skip_uncounted: true })
    stubStockApi({ [`POST ${COUNT_CLOSE}`]: error('count_closed', 409) })
    expect(await closeCount(COUNT.id)).toBe('count_closed')
    stubStockApi({ [`POST ${COUNT_CLOSE}`]: error('not_found', 404) })
    await expect(closeCount(COUNT.id)).rejects.toMatchObject({ kind: 'server' })
  })
})
