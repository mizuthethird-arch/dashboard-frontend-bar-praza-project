// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadRecipe, saveRecipe } from './recipe-api'

afterEach(() => vi.unstubAllGlobals())

const URL = '/api/v1/products/dish-1/recipe'
const LINE = {
  variant_id: 'v-racion',
  stock_item_id: 'i1',
  name: 'Pulpo cocido',
  unit: 'g',
  quantity_milli: 250_000,
}

function stub(answer: () => Response) {
  const fetcher = vi.fn(async () => answer())
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

const error = (code: string, status: number) =>
  Response.json({ error: { code, message: 'x' } }, { status })

describe('recipe api', () => {
  it('loads the lines of a dish without caching', async () => {
    const fetcher = stub(() => Response.json({ product_id: 'dish-1', lines: [LINE] }))
    expect(await loadRecipe('dish-1')).toEqual([LINE])
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(URL)
    expect(init.cache).toBe('no-store')
  })

  it('answers null when the person cannot manage stock', async () => {
    stub(() => error('forbidden', 403))
    expect(await loadRecipe('dish-1')).toBeNull()
  })

  it('refuses an answer that is not a recipe and passes other errors on', async () => {
    stub(() => Response.json({ lines: [{ variant_id: 1 }] }))
    await expect(loadRecipe('dish-1')).rejects.toMatchObject({ kind: 'contract' })
    stub(() => Response.json({ lines: 'no' }))
    await expect(loadRecipe('dish-1')).rejects.toMatchObject({ kind: 'contract' })
    stub(() => error('server', 500))
    await expect(loadRecipe('dish-1')).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadRecipe('dish-1')).rejects.toMatchObject({ kind: 'network' })
  })

  it('saves the whole recipe with the dish name and answers the saved lines', async () => {
    const fetcher = stub(() => Response.json({ product_id: 'dish-1', lines: [LINE] }))
    const lines = [{ variant_id: 'v-racion', stock_item_id: 'i1', quantity_milli: 250_000 }]
    expect(await saveRecipe('dish-1', 'Pulpo á feira', lines)).toEqual([LINE])
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(URL)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ product_name: 'Pulpo á feira', lines })
  })

  it('answers unknown_item when an item was archived meanwhile', async () => {
    stub(() => error('unknown_item', 422))
    expect(await saveRecipe('dish-1', 'P', [])).toBe('unknown_item')
  })

  it('reports a refused body as invalid and other errors by status', async () => {
    stub(() => error('validation_error', 400))
    await expect(saveRecipe('dish-1', 'P', [])).rejects.toMatchObject({ kind: 'invalid' })
    stub(() => error('forbidden', 403))
    await expect(saveRecipe('dish-1', 'P', [])).rejects.toMatchObject({ kind: 'forbidden' })
    stub(() => error('other', 422))
    await expect(saveRecipe('dish-1', 'P', [])).rejects.toBeTruthy()
    stub(() => new Response('down', { status: 502 }))
    await expect(saveRecipe('dish-1', 'P', [])).rejects.toMatchObject({ kind: 'server' })
    stub(() => Response.json({ nope: true }))
    await expect(saveRecipe('dish-1', 'P', [])).rejects.toMatchObject({ kind: 'contract' })
  })
})
