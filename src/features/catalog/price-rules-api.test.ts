// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  loadMenuSizes,
  loadPriceRules,
  savePriceRule,
  type PriceRuleInput,
} from './price-rules-api'

afterEach(() => vi.unstubAllGlobals())

const INPUT: PriceRuleInput = {
  name: 'Hora del vermú',
  kind: 'percent',
  value: 20,
  scope: 'category',
  target_id: 'c1',
  days: [6, 7],
  starts_at: '12:00',
  ends_at: '14:00',
  channels: ['bar', 'table'],
  is_active: true,
}
const RULE = { ...INPUT, id: 'r1', target_name: 'Vermú y cócteles' }

function stub(answer: () => Response) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    void url
    void init
    return answer()
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

const sent = (fetcher: ReturnType<typeof stub>) => {
  const [url, init] = fetcher.mock.calls[0] ?? []
  return { url, method: init?.method, body: JSON.parse(String(init?.body)) }
}

describe('the price rules api', () => {
  it('loads the rules, also one for the whole carta', async () => {
    const all = { ...RULE, id: 'r2', scope: 'all', target_id: null, target_name: null }
    const fetcher = stub(() => Response.json({ price_rules: [RULE, all] }))
    expect(await loadPriceRules()).toEqual([RULE, all])
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/admin/price-rules')
  })

  it('creates a rule without an id and replaces one with it', async () => {
    const created = stub(() => Response.json(RULE))
    await savePriceRule(INPUT, null)
    expect(sent(created)).toEqual({ url: '/api/v1/price-rules', method: 'POST', body: INPUT })
    const replaced = stub(() => Response.json(RULE))
    await savePriceRule(INPUT, 'r/1')
    expect(sent(replaced)).toEqual({ url: '/api/v1/price-rules/r%2F1', method: 'PUT', body: INPUT })
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [422, 'invalid'],
    [404, 'server'],
    [500, 'server'],
  ])('raises a %i as %s', async (status, kind) => {
    stub(() => new Response(null, { status }))
    await expect(loadPriceRules()).rejects.toMatchObject({ kind })
    await expect(loadMenuSizes()).rejects.toMatchObject({ kind })
    await expect(savePriceRule(INPUT, 'r1')).rejects.toMatchObject({ kind })
  })

  it('raises a lost connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadPriceRules()).rejects.toMatchObject({ kind: 'network' })
    await expect(savePriceRule(INPUT, null)).rejects.toMatchObject({ kind: 'network' })
  })

  it.each([
    ['no list', {}],
    ['null', null],
    ['an unknown kind', { price_rules: [{ ...RULE, kind: 'gift' }] }],
    ['an unknown scope', { price_rules: [{ ...RULE, scope: 'zone' }] }],
    ['a value in letters', { price_rules: [{ ...RULE, value: '20' }] }],
    ['a target that is a number', { price_rules: [{ ...RULE, target_id: 1 }] }],
    ['no target name', { price_rules: [{ ...RULE, target_name: undefined }] }],
    ['no state', { price_rules: [{ ...RULE, is_active: 1 }] }],
    ['no days', { price_rules: [{ ...RULE, days: null }] }],
  ])('refuses an answer with %s', async (_name, body) => {
    stub(() => Response.json(body))
    await expect(loadPriceRules()).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('loadMenuSizes', () => {
  const size = { id: 'v1', name: 'Ración', price_cents: 1100 }
  const menu = (dish: object) => ({ categories: [{ slug: 'raciones', items: [dish] }] })

  it('lists every size with its dish and category', async () => {
    const fetcher = stub(() => Response.json(menu({ id: 'd1', name: 'Pulpo', variants: [size] })))
    expect(await loadMenuSizes()).toEqual([
      { ...size, dishId: 'd1', dishName: 'Pulpo', category: 'raciones' },
    ])
    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/menu')
  })

  it.each([
    ['no categories', {}],
    ['a category without dishes', { categories: [{ slug: 'raciones' }] }],
    ['a dish without sizes', menu({ id: 'd1', name: 'Pulpo' })],
    [
      'a size without a price',
      menu({ id: 'd1', name: 'Pulpo', variants: [{ id: 'v1', name: 'x' }] }),
    ],
  ])('refuses a menu with %s', async (_name, body) => {
    stub(() => Response.json(body))
    await expect(loadMenuSizes()).rejects.toMatchObject({ kind: 'contract' })
  })
})
