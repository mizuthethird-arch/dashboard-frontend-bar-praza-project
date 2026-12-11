// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { PULPO, RIAS, sentBody, stubStockApi } from '../../../test/stock-api'
import { changeItem, createItem, createSupplier, loadStock, loadSuppliers } from './stock-api'

afterEach(() => vi.unstubAllGlobals())

const error = (code: string, status: number) => json({ error: { code, message: 'x' } }, status)

describe('stock api', () => {
  it('loads the stock and the suppliers', async () => {
    stubStockApi()
    expect((await loadStock()).map((item) => item.name)).toEqual([
      'Pulpo cocido',
      'Aceite de oliva',
      'Estrella Galicia',
    ])
    expect(await loadSuppliers()).toEqual([RIAS])
  })

  it('refuses a body that is not the contract', async () => {
    stubStockApi({
      'GET /api/v1/stock': json({ items: [{ id: 'x' }] }),
      'GET /api/v1/suppliers': json({}),
    })
    await expect(loadStock()).rejects.toMatchObject({ kind: 'contract' })
    await expect(loadSuppliers()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('turns 401, 403, a server error and no network into their kinds', async () => {
    stubStockApi({ 'GET /api/v1/stock': () => new Response(null, { status: 401 }) })
    await expect(loadStock()).rejects.toMatchObject({ kind: 'unauthorized' })
    stubStockApi({ 'GET /api/v1/stock': () => new Response(null, { status: 403 }) })
    await expect(loadStock()).rejects.toMatchObject({ kind: 'forbidden' })
    stubStockApi({ 'GET /api/v1/stock': () => new Response(null, { status: 500 }) })
    await expect(loadStock()).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadStock()).rejects.toMatchObject({ kind: 'network' })
  })

  it('creates an item and a supplier with JSON bodies', async () => {
    const fetcher = stubStockApi()
    const item = {
      name: 'Pan',
      unit: 'unit' as const,
      min_level_milli: 1000,
      tracking: true,
      supplier_id: null,
    }
    expect(await createItem(item)).toMatchObject({ name: 'Pan' })
    expect(sentBody(fetcher, 'POST', '/api/v1/stock/items')).toEqual(item)
    expect(await createSupplier({ name: 'Panadería' })).toMatchObject({ name: 'Panadería' })
  })

  it('changes an item', async () => {
    const fetcher = stubStockApi()
    expect(await changeItem(PULPO.id, { min_level_milli: 4_000_000 })).toMatchObject({
      min_level_milli: 4_000_000,
    })
    expect(sentBody(fetcher, 'PATCH', `/api/v1/stock/items/${PULPO.id}`)).toEqual({
      min_level_milli: 4_000_000,
    })
  })

  it('answers the conflicts by their code', async () => {
    stubStockApi({
      'POST /api/v1/stock/items': error('duplicate_name', 409),
      [`PATCH /api/v1/stock/items/${PULPO.id}`]: error('unit_locked', 409),
      'POST /api/v1/suppliers': error('duplicate_name', 409),
    })
    const item = {
      name: 'Pan',
      unit: 'g' as const,
      min_level_milli: 0,
      tracking: true,
      supplier_id: null,
    }
    expect(await createItem(item)).toBe('duplicate_name')
    expect(await changeItem(PULPO.id, { unit: 'ml' })).toBe('unit_locked')
    expect(await createSupplier({ name: 'X' })).toBe('duplicate_name')
  })

  it('treats a 400, a 404 and an unknown 409 as errors', async () => {
    stubStockApi({
      'POST /api/v1/stock/items': error('validation_error', 400),
      'POST /api/v1/suppliers': error('other', 409),
    })
    const item = {
      name: 'Pan',
      unit: 'g' as const,
      min_level_milli: 0,
      tracking: true,
      supplier_id: null,
    }
    await expect(createItem(item)).rejects.toMatchObject({ kind: 'invalid' })
    await expect(createSupplier({ name: 'X' })).rejects.toMatchObject({ kind: 'server' })
    await expect(changeItem('missing', { tracking: false })).rejects.toMatchObject({
      kind: 'server',
    })
  })
  it('treats a 409 without a known code and a write with a bad body as errors', async () => {
    stubStockApi({
      'POST /api/v1/stock/items': () => new Response('not json', { status: 409 }),
      'POST /api/v1/suppliers': json({ nope: true }, 201),
      [`PATCH /api/v1/stock/items/${PULPO.id}`]: json({ error: 'flat' }, 409),
    })
    const item = {
      name: 'Pan',
      unit: 'g' as const,
      min_level_milli: 0,
      tracking: true,
      supplier_id: null,
    }
    await expect(createItem(item)).rejects.toMatchObject({ kind: 'server' })
    await expect(createSupplier({ name: 'X' })).rejects.toMatchObject({ kind: 'contract' })
    await expect(changeItem(PULPO.id, { tracking: false })).rejects.toMatchObject({
      kind: 'server',
    })
  })
})
