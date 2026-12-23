// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../shared/api/errors'
import { emptyDish, type DishForm } from './dish-form'
import {
  loadCarta,
  loadDishForm,
  loadDailyPicks,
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
  photo: null,
  translations: {
    gl: { name: 'Polbo', description: null },
    en: { name: null, description: null },
    pt: { name: null, description: null },
  },
  ...overrides,
})

const dish = (overrides: Partial<DishForm> = {}): DishForm => ({
  ...emptyDish('raciones'),
  name: 'Pulpo á feira',
  variants: [{ name: 'Media', price: '11' }],
  allergens: [{ code: 'moluscos', may_contain: false }],
  channel: 'app',
  translations: {
    gl: { name: 'Polbo á feira', description: '' },
    en: { name: '', description: '' },
    pt: { name: '', description: '' },
  },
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
      'PUT /api/v1/translations/product/new-id',
      'PATCH /api/v1/products/new-id',
    ])
    expect(calls[0]?.body).toMatchObject({
      category: 'raciones',
      name: 'Pulpo á feira',
      channel: 'hidden',
    })
    expect(calls[1]?.body).toEqual({ variants: [{ name: 'Media', price_cents: 1100 }] })
    expect(calls[2]?.body).toEqual({ allergens: [{ code: 'moluscos', may_contain: false }] })
    expect(calls[3]?.body).toEqual({
      locale: 'gl',
      fields: { name: 'Polbo á feira', description: '' },
    })
    expect(calls[4]?.body).toEqual({ channel: 'app' })
  })

  it('updates an existing dish with PATCH and skips the allergens while they are unknown', async () => {
    const calls = stubApi()
    await saveDish(
      dish({
        allergens: null,
        channel: 'hidden',
        translations: {
          gl: { name: '', description: '' },
          en: { name: '', description: '' },
          pt: { name: '', description: '' },
        },
      }),
      'dish-1',
      null,
    )
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'PATCH /api/v1/products/dish-1',
      'PUT /api/v1/products/dish-1/variants',
      'PUT /api/v1/translations/product/dish-1',
      'PUT /api/v1/translations/product/dish-1',
      'PUT /api/v1/translations/product/dish-1',
      'PATCH /api/v1/products/dish-1',
    ])
  })

  it('uploads a photo with a signed address, then confirms it', async () => {
    const calls = stubApi((call) =>
      call.url.endsWith('/media')
        ? Response.json({
            media_id: 'm1',
            upload_url: 'https://media.bp.localhost/bp-media/x?sig=1',
          })
        : Response.json({ id: 'm1' }),
    )
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'pulpo.jpg', {
      type: 'image/jpeg',
    })
    await saveDish(dish(), 'dish-1', photo)
    const steps = calls
      .filter((call) => call.url.includes('/media') || call.url.includes('media.bp'))
      .map((call) => `${call.method} ${call.url}`)
    expect(steps).toEqual([
      'POST /api/v1/products/dish-1/media',
      'PUT https://media.bp.localhost/bp-media/x?sig=1',
      'POST /api/v1/products/dish-1/media/m1/confirm',
    ])
    expect(calls.find((call) => call.url.endsWith('/media'))?.body).toEqual({
      content_type: 'image/jpeg',
      bytes: 3,
    })
    const upload = calls.find((call) => call.url.startsWith('https://media'))
    expect(upload?.headers['Content-Type']).toBe('image/jpeg')
    expect(upload?.headers['X-CSRF-Token']).toBeUndefined()
  })

  it('does not confirm a photo the storage refused, or one it could not reach', async () => {
    const photo = new File(['x'], 'p.png', { type: 'image/png' })
    const ticket = Response.json({ media_id: 'm1', upload_url: 'https://media.bp.localhost/u' })
    const refused = stubApi((call) => {
      if (call.url.endsWith('/media')) return ticket.clone()
      return call.url.startsWith('https://')
        ? new Response(null, { status: 403 })
        : Response.json({})
    })
    await expect(saveDish(dish(), 'dish-1', photo)).rejects.toMatchObject({ kind: 'server' })
    expect(refused.some((call) => call.url.endsWith('/confirm'))).toBe(false)

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/media')) return ticket.clone()
        return url.startsWith('https://')
          ? Promise.reject(new TypeError('offline'))
          : Response.json({})
      }),
    )
    await expect(saveDish(dish(), 'dish-1', photo)).rejects.toMatchObject({ kind: 'network' })
  })

  it('reports an upload ticket without an address as a contract error', async () => {
    stubApi(() => Response.json({ media_id: 'm1' }))
    const photo = new File(['x'], 'p.png', { type: 'image/png' })
    await expect(saveDish(dish(), 'dish-1', photo)).rejects.toMatchObject({ kind: 'contract' })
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
    await expect(loadDailyPicks('')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('reads the picks of a day with their notes, and refuses an answer without items', async () => {
    stubApi(() =>
      Response.json({
        date: '2026-12-07',
        items: [
          { id: 'f1', kind: 'plato_del_dia', product_id: 'd1', product_name: 'Pulpo', note: null },
          { id: 'f2', kind: 'temporada', product_id: 'd2', product_name: 'Flan', note: 'De hoy' },
        ],
      }),
    )
    expect(await loadDailyPicks('2026-12-07')).toEqual([
      { kind: 'plato_del_dia', product_id: 'd1', note: '' },
      { kind: 'temporada', product_id: 'd2', note: 'De hoy' },
    ])
    stubApi(() => Response.json({ date: '2026-12-07' }))
    await expect(loadDailyPicks('')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('asks for the day that was chosen, or for today when none was', async () => {
    const calls = stubApi(() => Response.json({ date: 'x', items: [] }))
    await loadDailyPicks('2026-12-07')
    await loadDailyPicks('')
    expect(calls.map((call) => call.url)).toEqual([
      '/api/v1/admin/daily-features?date=2026-12-07',
      '/api/v1/admin/daily-features',
    ])
  })

  it('saves the picks with the day, and leaves the day out when none was chosen', async () => {
    const calls = stubApi(() => Response.json({}))
    const picks = [{ kind: 'de_la_casa' as const, product_id: 'd1', note: ' Con pimentón ' }]
    await saveDailyPicks('2026-12-07', picks)
    await saveDailyPicks('', [{ kind: 'temporada', product_id: 'd2', note: '' }])
    expect(calls[0]?.body).toEqual({
      date: '2026-12-07',
      items: [{ kind: 'de_la_casa', product_id: 'd1', note: 'Con pimentón' }],
    })
    expect(calls[1]?.body).toEqual({ items: [{ kind: 'temporada', product_id: 'd2', note: null }] })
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
        translations: {
          gl: { name: 'Polbo', description: '' },
          en: { name: 'Octopus', description: '' },
          pt: { name: 'Polvo', description: '' },
        },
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
    const sent = calls
      .filter((call) => call.url.includes('/translations/'))
      .map((call) => call.body)
    expect(sent).toEqual([
      { locale: 'gl', fields: { name: 'Polbo', description: '' } },
      { locale: 'en', fields: { name: 'Octopus', description: '' } },
      { locale: 'pt', fields: { name: 'Polvo', description: '' } },
    ])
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
      translations: {
        gl: { name: 'Polbo', description: '' },
        en: { name: '', description: '' },
        pt: { name: '', description: '' },
      },
      photoUrl: null,
      description: 'Con aceite',
      badge: 'nuevo',
      variants: [{ name: 'Ración', price: '11,00' }],
      allergens: [{ code: 'moluscos', may_contain: false }],
      channel: 'all',
    })
  })

  it('keeps the id of each price, so the recipe can name it', async () => {
    stubApi(() =>
      Response.json(detail({ variants: [{ id: 'v-racion', name: 'Ración', price_cents: 1900 }] })),
    )
    expect((await loadDishForm('dish-1')).variants).toEqual([
      { id: 'v-racion', name: 'Ración', price: '19,00' },
    ])
  })

  it('reads the VAT rate of each price and sends it back', async () => {
    stubApi(() =>
      Response.json(detail({ variants: [{ name: 'Copa', price_cents: 1900, vat_rate_bp: 2100 }] })),
    )
    expect((await loadDishForm('dish-1')).variants).toEqual([
      { name: 'Copa', price: '19,00', vatRateBp: 2100 },
    ])
    const calls = stubApi(() => Response.json({}))
    await saveDish(dish({ variants: [{ name: 'Copa', price: '19', vatRateBp: 2100 }] }), 'd', null)
    const sent = calls.find((call) => call.url.endsWith('/variants'))
    expect(sent?.body).toEqual({
      variants: [{ name: 'Copa', price_cents: 1900, vat_rate_bp: 2100 }],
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
      translations: {
        gl: { name: '', description: '' },
        en: { name: '', description: '' },
        pt: { name: '', description: '' },
      },
    })
  })

  it('reports a dish answer that is not a dish, or is empty, as a contract error', async () => {
    stubApi(() => Response.json({ nope: true }))
    await expect(loadDishForm('dish-1')).rejects.toMatchObject({ kind: 'contract' })
    stubApi(() => new Response(null, { status: 204 }))
    await expect(loadDishForm('dish-1')).rejects.toMatchObject({ kind: 'contract' })
  })
})
