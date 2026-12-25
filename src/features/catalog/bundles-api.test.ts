// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadBundles, loadChoices, saveBundle } from './bundles-api'

afterEach(() => vi.unstubAllGlobals())

const INPUT = {
  name: 'Menú del día',
  description: null,
  price_cents: 1350,
  is_active: true,
  days: [1, 2, 3, 4, 5],
  starts_at: '13:00',
  ends_at: '16:00',
  starts_on: '2026-12-24',
  ends_on: null,
  translations: {
    gl: { name: 'Menú do día', description: null, courses: ['Primeiro'] },
    en: { name: null, description: null, courses: [null] },
    pt: { name: null, description: null, courses: [null] },
  },
  courses: [{ name: 'Primero', options: [{ variant_id: 'v1', price_delta_cents: 0 }] }],
}
const BUNDLE = {
  ...INPUT,
  id: 'b1',
  courses: [
    {
      name: 'Primero',
      options: [{ id: 'o1', variant_id: 'v1', name: 'Caldo', price_delta_cents: 0 }],
    },
  ],
}

function stub(answer: () => Response) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    void url
    void init
    return answer()
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

const sent = (fetcher: ReturnType<typeof stub>) => {
  const [url, init] = fetcher.mock.calls[0] ?? []
  return { url, method: init?.method, body: JSON.parse(String(init?.body)) }
}

describe('the bundles api', () => {
  it('loads the bundles', async () => {
    const fetcher = stub(() => Response.json({ bundles: [BUNDLE] }))
    expect(await loadBundles()).toEqual([BUNDLE])
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/admin/bundles')
  })

  it('creates a bundle without an id and replaces one with it', async () => {
    const created = stub(() => Response.json(BUNDLE))
    await saveBundle(INPUT, null)
    expect(sent(created)).toEqual({ url: '/api/v1/bundles', method: 'POST', body: INPUT })
    const replaced = stub(() => Response.json(BUNDLE))
    await saveBundle(INPUT, 'b1')
    expect(sent(replaced)).toEqual({ url: '/api/v1/bundles/b1', method: 'PUT', body: INPUT })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [422, 'invalid'],
    [404, 'server'],
    [500, 'server'],
  ])('raises a %i as %s', async (status, kind) => {
    stub(() => new Response(null, { status }))
    await expect(loadBundles()).rejects.toMatchObject({ kind })
    await expect(saveBundle(INPUT, null)).rejects.toMatchObject({ kind })
    await expect(saveBundle(INPUT, 'b1')).rejects.toMatchObject({ kind })
  })

  it('raises a lost connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadBundles()).rejects.toMatchObject({ kind: 'network' })
    await expect(saveBundle(INPUT, null)).rejects.toMatchObject({ kind: 'network' })
    await expect(loadChoices()).rejects.toMatchObject({ kind: 'network' })
  })

  it.each([
    ['no list', {}],
    ['null', null],
    ['a bundle without a price', { bundles: [{ ...BUNDLE, price_cents: '13' }] }],
    ['a bundle without days', { bundles: [{ ...BUNDLE, days: null }] }],
    ['a course without options', { bundles: [{ ...BUNDLE, courses: [{ name: 'Primero' }] }] }],
  ])('refuses an answer with %s', async (_name, body) => {
    stub(() => Response.json(body))
    await expect(loadBundles()).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('loadChoices', () => {
  const dish = (name: string, variants: { id: string; name: string }[]) => ({
    id: name,
    name,
    is_available: false,
    variants: variants.map((variant) => ({ ...variant, price_cents: 500 })),
  })

  it('offers every price on the public menu, with its name only when the dish has several', async () => {
    const fetcher = stub(() =>
      Response.json({
        categories: [
          {
            slug: 'raciones',
            name: 'Raciones',
            items: [
              dish('Caldo', [{ id: 'v1', name: 'Ración' }]),
              dish('Pulpo', [
                { id: 'v2', name: 'Media' },
                { id: 'v3', name: 'Ración' },
              ]),
            ],
          },
          { slug: 'vacia', name: 'Vacía', items: [] },
        ],
      }),
    )
    expect(await loadChoices()).toEqual([
      { variantId: 'v1', label: 'Caldo' },
      { variantId: 'v2', label: 'Pulpo · Media' },
      { variantId: 'v3', label: 'Pulpo · Ración' },
    ])
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/menu')
  })

  it('refuses a menu it cannot read', async () => {
    stub(() => Response.json({ categories: 'x' }))
    await expect(loadChoices()).rejects.toMatchObject({ kind: 'contract' })
    stub(() => new Response('<html>'))
    await expect(loadChoices()).rejects.toMatchObject({ kind: 'contract' })
  })
})
