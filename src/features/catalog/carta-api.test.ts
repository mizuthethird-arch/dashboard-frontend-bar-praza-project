// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../shared/api/errors'
import { emptyDish, type DishForm } from './dish-form'
import {
  loadCarta,
  loadDishForm,
  loadTodayPicks,
  saveCategoryOrder,
  saveDailyPicks,
  saveDish,
  setAvailability,
} from './carta-api'

type Call = { method: string; url: string; body: unknown; headers: Record<string, string> }

const detail = (overrides: Record<string, unknown> = {}) => ({
  id: 'dish-1',
  category: 'raciones',
  name: 'Pulpo á feira',
  description: 'Con aceite',
  badge: 'nuevo',
  channel: 'all',
  allergens_confirmed: true,
  variants: [{ name: 'Ración', price_cents: 1100 }],
  allergens: [{ code: 'moluscos', may_contain: false }],
  translations: { gl: 'Polbo', en: null },
  ...overrides,
})

const dish = (overrides: Partial<DishForm> = {}): DishForm => ({
  ...emptyDish('raciones'),
  name: 'Pulpo á feira',
  variants: [{ name: 'Media', price: '11' }],
  allergens: [{ code: 'moluscos', may_contain: false }],
  channel: 'app',
  translations: { gl: 'Polbo á feira', en: '', pt: '' },
  ...overrides,
})

function stubApi(
  responder: (call: Call) => Response = () => Response.json({ id: 'new-id' }, { status: 200 }),
) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const headers = (init.headers ?? {}) as Record<string, string>
      const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
      const call = { method: init.method ?? 'GET', url, body, headers }
      calls.push(call)
      return responder(call)
    }),
  )
  return calls
}

describe('carta API', () => {
  beforeEach(() => {
    document.cookie = 'bp_csrf=t; path=/'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.cookie = 'bp_csrf=; Max-Age=0; path=/'
  })

  it('creates a new dish hidden, then saves its prices, allergens, names and channel in that order', async () => {
    const calls = stubApi()
    const id = await saveDish(dish(), null, null)
    expect(id).toBe('new-id')
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'POST /api/v1/products',
      'PUT /api/v1/products/new-id/variants',
      'PUT /api/v1/products/new-id/allergens',
      'PUT /api/v1/translations/products/new-id',
      'PATCH /api/v1/products/new-id',
    ])
    expect(calls[0]?.body).toMatchObject({
      category: 'raciones',
      name: 'Pulpo á feira',
      channel: 'hidden',
    })
    expect(calls[1]?.body).toEqual({ variants: [{ name: 'Media', price_cents: 1100 }] })
    expect(calls[2]?.body).toEqual({ allergens: [{ code: 'moluscos', may_contain: false }] })
    expect(calls[3]?.body).toEqual({ translations: { gl: 'Polbo á feira' } })
    expect(calls[4]?.body).toEqual({ channel: 'app' })
  })

  it('updates an existing dish with PATCH and skips the allergens while they are unknown', async () => {
    const calls = stubApi()
    await saveDish(
      dish({ allergens: null, channel: 'hidden', translations: { gl: '', en: '', pt: '' } }),
      'dish-1',
      null,
    )
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'PATCH /api/v1/products/dish-1',
      'PUT /api/v1/products/dish-1/variants',
      'PATCH /api/v1/products/dish-1',
    ])
  })

  it('sends the photo as the raw image with its own content type', async () => {
    const calls = stubApi()
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'pulpo.jpg', {
      type: 'image/jpeg',
    })
    await saveDish(dish(), 'dish-1', photo)
    const upload = calls.find((call) => call.url.endsWith('/media'))
    expect(upload?.method).toBe('POST')
    expect(upload?.headers['Content-Type']).toBe('image/jpeg')
  })

  it('sends nothing when a price is not euros', async () => {
    const calls = stubApi()
    await expect(
      saveDish(dish({ variants: [{ name: 'Media', price: 'doce' }] }), null, null),
    ).rejects.toMatchObject({
      kind: 'contract',
    })
    expect(calls).toEqual([])
  })

  it('sends a description that was typed', async () => {
    const calls = stubApi()
    await saveDish(dish({ description: 'Con pimentón' }), null, null)
    expect(calls[0]?.body).toMatchObject({ description: 'Con pimentón' })
  })

  it('sends the CSRF header on every write', async () => {
    const calls = stubApi()
    await saveDish(dish(), 'dish-1', null)
    expect(
      calls.every((call) => call.method === 'GET' || call.headers['X-CSRF-Token'] === 't'),
    ).toBe(true)
  })

  it('writes only the categories that moved', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))
    await saveCategoryOrder([
      { id: 'c1', slug: 'bocadillos', name: 'Bocadillos', sort: 1, count: 0 },
      { id: 'c2', slug: 'raciones', name: 'Raciones', sort: 0, count: 5 },
    ])
    expect(calls.map((call) => [call.method, call.url, call.body])).toEqual([
      ['PATCH', '/api/v1/categories/c1', { sort: 0 }],
      ['PATCH', '/api/v1/categories/c2', { sort: 1 }],
    ])
  })

  it('does not write a category that keeps its place', async () => {
    const calls = stubApi(() => new Response(null, { status: 204 }))
    await saveCategoryOrder([
      { id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 5 },
      { id: 'c2', slug: 'postres', name: 'Postres', sort: 1, count: 0 },
    ])
    expect(calls).toEqual([])
  })

  it('reads the carta and refuses an answer that is not the carta', async () => {
    stubApi(() => Response.json({ categories: [], items: [] }))
    expect(await loadCarta()).toEqual({ categories: [], items: [] })
  })

  it('reports a carta that does not match the contract', async () => {
    stubApi(() => Response.json({ nope: true }))
    await expect(loadCarta()).rejects.toMatchObject({ kind: 'contract' })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [500, 'server'],
  ])('maps a %i answer to %s', async (status, kind) => {
    stubApi(() => new Response(null, { status }))
    await expect(loadCarta()).rejects.toBeInstanceOf(ApiError)
    await expect(loadCarta()).rejects.toMatchObject({ kind })
  })

  it('reports a dropped connection as a network error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    await expect(loadCarta()).rejects.toMatchObject({ kind: 'network' })
  })

  it('reads an empty answer as nothing, and a body that is not JSON as a contract error', async () => {
    stubApi(() => new Response(null, { status: 204 }))
    expect(await setAvailability('d1', false)).toBeNull()
    stubApi(() => new Response('<html>', { status: 200 }))
    await expect(loadTodayPicks()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('reads the picks of the day and saves them, with no plato when there is none', async () => {
    const calls = stubApi(() => Response.json({ plato_del_dia: null, specials: [] }))
    expect(await loadTodayPicks()).toEqual({ plato_del_dia: null, specials: [] })
    await saveDailyPicks(null, [])
    expect(calls[1]?.body).toEqual({ plato_del_dia: null, specials: [] })
  })

  it('keeps the description of a dish that was not loaded, and clears one that was emptied', async () => {
    const calls = stubApi()
    await saveDish(dish({ description: null }), 'dish-1', null)
    expect(calls[0]?.body).not.toHaveProperty('description')
    await saveDish(dish({ description: '  ', badge: ' nuevo ' }), 'dish-1', null)
    const update = calls.filter(
      (call) => call.method === 'PATCH' && call.url === '/api/v1/products/dish-1',
    )
    expect(update[2]?.body).toMatchObject({ description: null, badge: 'nuevo' })
  })

  it('saves a dish with several prices and a translation in each language', async () => {
    const calls = stubApi()
    await saveDish(
      dish({
        variants: [
          { name: 'Media', price: '5' },
          { name: 'Entera', price: '9,90' },
        ],
        translations: { gl: 'Polbo', en: 'Octopus', pt: 'Polvo' },
      }),
      'dish-1',
      null,
    )
    expect(calls.find((call) => call.url.endsWith('/variants'))?.body).toEqual({
      variants: [
        { name: 'Media', price_cents: 500 },
        { name: 'Entera', price_cents: 990 },
      ],
    })
    expect(calls.find((call) => call.url.includes('/translations/'))?.body).toEqual({
      translations: { gl: 'Polbo', en: 'Octopus', pt: 'Polvo' },
    })
  })

  it('reports a dish answer without an id as a contract error', async () => {
    stubApi(() => Response.json({}))
    await expect(saveDish(dish(), null, null)).rejects.toMatchObject({ kind: 'contract' })
  })

  it('loads a dish in full, with its prices in euros and its allergens when confirmed', async () => {
    const calls = stubApi(() => Response.json(detail()))
    const form = await loadDishForm('dish-1')
    expect(calls[0]?.url).toBe('/api/v1/admin/products/dish-1')
    expect(form).toEqual({
      category: 'raciones',
      name: 'Pulpo á feira',
      translations: { gl: 'Polbo', en: '', pt: '' },
      description: 'Con aceite',
      badge: 'nuevo',
      variants: [{ name: 'Ración', price: '11,00' }],
      allergens: [{ code: 'moluscos', may_contain: false }],
      channel: 'all',
    })
  })

  it('leaves the allergens unknown while they are not confirmed', async () => {
    stubApi(() =>
      Response.json(detail({ allergens_confirmed: false, allergens: [], channel: 'hidden' })),
    )
    expect((await loadDishForm('dish-1')).allergens).toBeNull()
  })

  it('shows an empty description, badge and translation when the server has none', async () => {
    stubApi(() => Response.json(detail({ description: null, badge: null, translations: {} })))
    expect(await loadDishForm('dish-1')).toMatchObject({
      description: '',
      badge: '',
      translations: { gl: '', en: '', pt: '' },
    })
  })

  it('reports a dish answer that is not a dish, or is empty, as a contract error', async () => {
    stubApi(() => Response.json({ nope: true }))
    await expect(loadDishForm('dish-1')).rejects.toMatchObject({ kind: 'contract' })
    stubApi(() => new Response(null, { status: 204 }))
    await expect(loadDishForm('dish-1')).rejects.toMatchObject({ kind: 'contract' })
  })
})
