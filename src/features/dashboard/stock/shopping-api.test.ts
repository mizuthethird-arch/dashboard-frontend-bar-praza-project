// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  PULPO,
  sentBody,
  SHOPPING_LINE,
  SHOPPING_PAN,
  SHOPPING_PULPO,
  stubStockApi,
} from '../../../test/stock-api'
import {
  changeShoppingLine,
  loadSharedList,
  loadShoppingList,
  shareShoppingList,
} from './shopping-api'

afterEach(() => vi.unstubAllGlobals())

const error = (code: string, status: number) => json({ error: { code, message: 'x' } }, status)
const SHARED = '/api/v1/share/tok-abc'

describe('shopping list api', () => {
  it('reads the lines and refuses a body that is not the contract', async () => {
    stubStockApi()
    expect(await loadShoppingList()).toEqual([SHOPPING_PULPO, SHOPPING_PAN])
    stubStockApi({ 'GET /api/v1/shopping-list': json({ lines: [{ name: 1 }] }) })
    await expect(loadShoppingList()).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ 'GET /api/v1/shopping-list': error('forbidden', 403) })
    await expect(loadShoppingList()).rejects.toMatchObject({ kind: 'forbidden' })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadShoppingList()).rejects.toMatchObject({ kind: 'network' })
  })

  it('ticks a line or changes its quantity', async () => {
    const fetcher = stubStockApi()
    expect(await changeShoppingLine(PULPO.id, { bought: true })).toEqual({
      ...SHOPPING_PULPO,
      bought: true,
    })
    expect(sentBody(fetcher, 'PATCH', SHOPPING_LINE)).toEqual({ bought: true })
    stubStockApi({ [`PATCH ${SHOPPING_LINE}`]: error('not_found', 404) })
    expect(await changeShoppingLine(PULPO.id, { quantity_milli: 5 })).toBe('gone')
    stubStockApi({ [`PATCH ${SHOPPING_LINE}`]: error('validation_error', 400) })
    await expect(changeShoppingLine(PULPO.id, { quantity_milli: 0 })).rejects.toMatchObject({
      kind: 'invalid',
    })
    stubStockApi({ [`PATCH ${SHOPPING_LINE}`]: json({ bought: 'yes' }) })
    await expect(changeShoppingLine(PULPO.id, { bought: true })).rejects.toMatchObject({
      kind: 'contract',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(changeShoppingLine(PULPO.id, { bought: true })).rejects.toMatchObject({
      kind: 'network',
    })
  })

  it('makes a share link, or says it failed', async () => {
    stubStockApi()
    expect(await shareShoppingList()).toEqual({
      token: 'tok-abc',
      expires_at: '2026-12-18T10:00:00.000Z',
    })
    stubStockApi({ 'POST /api/v1/shopping-list/share': error('share_failed', 502) })
    await expect(shareShoppingList()).rejects.toMatchObject({ kind: 'server' })
    stubStockApi({ 'POST /api/v1/shopping-list/share': json({ token: 1 }, 201) })
    await expect(shareShoppingList()).rejects.toMatchObject({ kind: 'contract' })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(shareShoppingList()).rejects.toMatchObject({ kind: 'network' })
  })

  it('reads a shared list without stock levels, or says the link is unknown or expired', async () => {
    const line = {
      name: 'Pulpo cocido',
      unit: 'g',
      quantity_milli: 1,
      bought: false,
      supplier_name: null,
    }
    stubStockApi({ [`GET ${SHARED}`]: json({ lines: [line] }) })
    expect(await loadSharedList('tok-abc')).toEqual([line])
    stubStockApi({ [`GET ${SHARED}`]: error('not_found', 404) })
    expect(await loadSharedList('tok-abc')).toBe('not_found')
    stubStockApi({ [`GET ${SHARED}`]: error('link_expired', 410) })
    expect(await loadSharedList('tok-abc')).toBe('expired')
    stubStockApi({ [`GET ${SHARED}`]: json({ lines: 'x' }) })
    await expect(loadSharedList('tok-abc')).rejects.toMatchObject({ kind: 'contract' })
    stubStockApi({ [`GET ${SHARED}`]: error('share_failed', 502) })
    await expect(loadSharedList('tok-abc')).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadSharedList('tok-abc')).rejects.toMatchObject({ kind: 'network' })
  })

  it('never asks the server for a token with characters a link never has', async () => {
    const fetcher = stubStockApi()
    expect(await loadSharedList('../stock')).toBe('not_found')
    expect(await loadSharedList('')).toBe('not_found')
    expect(fetcher).not.toHaveBeenCalled()
  })
})
