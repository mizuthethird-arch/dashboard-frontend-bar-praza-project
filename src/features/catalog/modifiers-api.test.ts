// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  loadDishGroups,
  loadGroups,
  removeGroup,
  saveDishGroups,
  saveGroup,
  type SharedGroup,
} from './modifiers-api'

afterEach(() => vi.unstubAllGlobals())

const SALSA = {
  id: 'g1',
  name: 'Salsa',
  min_choices: 1,
  max_choices: 1,
  modifiers: [
    { id: 'm1', name: 'Dulce', price_delta_cents: 0, allergens: null },
    { id: 'm2', name: 'Picante', price_delta_cents: 50, allergens: [] },
  ],
}
const EXTRAS = {
  id: 'g2',
  name: 'Extras',
  min_choices: 0,
  max_choices: 2,
  modifiers: [
    {
      id: 'm3',
      name: 'Queso',
      price_delta_cents: 150,
      allergens: [{ code: 'leche', may_contain: false }],
    },
    {
      id: 'm4',
      name: 'Bacon',
      price_delta_cents: 200,
      allergens: [{ code: 'soja', may_contain: true }],
    },
  ],
}
const SALSA_INPUT = {
  id: 'g1',
  name: 'Salsa',
  min_choices: 1,
  max_choices: 1,
  modifiers: [
    { name: 'Dulce', price_delta_cents: 0, allergens: null },
    { name: 'Picante', price_delta_cents: 50, allergens: [] },
  ],
}
const EXTRAS_INPUT = {
  id: 'g2',
  name: 'Extras',
  min_choices: 0,
  max_choices: 2,
  modifiers: [
    { name: 'Queso', price_delta_cents: 150, allergens: [{ code: 'leche', may_contain: false }] },
    { name: 'Bacon', price_delta_cents: 200, allergens: [{ code: 'soja', may_contain: true }] },
  ],
}
const SHARED: SharedGroup = {
  ...SALSA,
  products: [
    { id: 'd1', name: 'Pulpo' },
    { id: 'd2', name: 'Raxo' },
  ],
}

const withAllergens = (allergens: unknown) => ({
  groups: [
    { ...SHARED, modifiers: [{ id: 'm1', name: 'Dulce', price_delta_cents: 0, allergens }] },
  ],
})

type Answer = () => Response

/** Answers by "METHOD url"; every other call is a 404. */
function stub(answers: Record<string, Answer>) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const answer = answers[`${init?.method ?? 'GET'} ${url}`]
    return answer ? answer() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

const detail = (groups?: unknown) => () =>
  Response.json({ id: 'd1', name: 'Pulpo', variants: [], modifier_groups: groups })
const saved = () => Response.json({ id: 'd1', groups: [] })
const puts = (fetcher: ReturnType<typeof stub>) =>
  fetcher.mock.calls
    .filter(([, init]) => init?.method === 'PUT')
    .map(([url, init]) => [url, JSON.parse(String(init?.body))])

const GROUPS_URL = 'GET /api/v1/admin/modifier-groups'
const DISH_URL = 'GET /api/v1/admin/products/d1'
const SAVE_URL = 'PUT /api/v1/products/d1/modifiers'

describe('reading the groups', () => {
  it('loads the shared groups with the dishes that use them', async () => {
    stub({ [GROUPS_URL]: () => Response.json({ groups: [SHARED] }) })
    expect(await loadGroups()).toEqual([SHARED])
  })

  it('loads the groups of one dish, and none from a service that does not know them', async () => {
    stub({ [DISH_URL]: detail([SALSA]) })
    expect(await loadDishGroups('d1')).toEqual([SALSA])
    stub({ [DISH_URL]: detail() })
    expect(await loadDishGroups('d1')).toEqual([])
  })

  it.each([
    ['no list', {}],
    ['null', null],
    ['a list that is a text', { groups: 'x' }],
    ['a group without a name', { groups: [{ ...SHARED, name: 5 }] }],
    ['a group without options', { groups: [{ ...SHARED, modifiers: null }] }],
    ['an option without a price', { groups: [{ ...SHARED, modifiers: [{ id: 'm', name: 'x' }] }] }],
    ['allergens that are a text', withAllergens('leche')],
    ['an allergen that is a text', withAllergens(['leche'])],
    ['an allergen without a code', withAllergens([{ may_contain: true }])],
    ['an allergen without its traces mark', withAllergens([{ code: 'leche' }])],
    ['a traces mark that is a text', withAllergens([{ code: 'leche', may_contain: 'no' }])],
    ['a group without its dishes', { groups: [SALSA] }],
  ])('refuses an answer with %s', async (_name, body) => {
    stub({ [GROUPS_URL]: () => Response.json(body) })
    await expect(loadGroups()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('refuses a dish whose groups cannot be read, and a page instead of JSON', async () => {
    stub({ [DISH_URL]: detail('x') })
    await expect(loadDishGroups('d1')).rejects.toMatchObject({ kind: 'contract' })
    stub({ [DISH_URL]: () => new Response('<html>') })
    await expect(loadDishGroups('d1')).rejects.toMatchObject({ kind: 'contract' })
  })
})

describe('saving the groups of a dish', () => {
  it('sends the whole list with the CSRF token', async () => {
    const fetcher = stub({ [SAVE_URL]: saved })
    await saveDishGroups('d1', [SALSA_INPUT])
    expect(puts(fetcher)).toEqual([['/api/v1/products/d1/modifiers', { groups: [SALSA_INPUT] }]])
    const headers = fetcher.mock.calls[0]?.[1]?.headers as Record<string, string>
    expect(headers['X-CSRF-Token']).toBe('test')
    expect(headers['Content-Type']).toBe('application/json')
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [422, 'invalid'],
    [404, 'server'],
    [500, 'server'],
  ])('raises a %i as %s, on reads and writes', async (status, kind) => {
    const refuse = () => new Response(null, { status })
    stub({ [GROUPS_URL]: refuse, [SAVE_URL]: refuse })
    await expect(loadGroups()).rejects.toMatchObject({ kind })
    await expect(saveDishGroups('d1', [])).rejects.toMatchObject({ kind })
  })

  it('raises a lost connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadGroups()).rejects.toMatchObject({ kind: 'network' })
    await expect(saveDishGroups('d1', [])).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('saveGroup', () => {
  it('replaces the group with the same id and keeps the others as they were', async () => {
    const fetcher = stub({ [DISH_URL]: detail([EXTRAS, SALSA]), [SAVE_URL]: saved })
    const changed = { ...SALSA_INPUT, name: 'Salsas' }
    await saveGroup(changed, 'd1')
    expect(puts(fetcher)).toEqual([
      ['/api/v1/products/d1/modifiers', { groups: [EXTRAS_INPUT, changed] }],
    ])
  })

  it('sends null for an option of another group whose allergens the service does not send', async () => {
    const modifiers = [{ id: 'm3', name: 'Queso', price_delta_cents: 150 }]
    const fetcher = stub({
      [DISH_URL]: detail([{ ...EXTRAS, modifiers }, SALSA]),
      [SAVE_URL]: saved,
    })
    await saveGroup(SALSA_INPUT, 'd1')
    const sent = [{ name: 'Queso', price_delta_cents: 150, allergens: null }]
    expect(puts(fetcher)).toEqual([
      [
        '/api/v1/products/d1/modifiers',
        { groups: [{ ...EXTRAS_INPUT, modifiers: sent }, SALSA_INPUT] },
      ],
    ])
  })

  it('adds a new group after the ones of the dish', async () => {
    const fetcher = stub({ [DISH_URL]: detail([EXTRAS]), [SAVE_URL]: saved })
    const created = {
      name: 'Pan',
      min_choices: 0,
      max_choices: 1,
      modifiers: [{ name: 'Con pan', price_delta_cents: 100, allergens: null }],
    }
    await saveGroup(created, 'd1')
    expect(puts(fetcher)).toEqual([
      ['/api/v1/products/d1/modifiers', { groups: [EXTRAS_INPUT, created] }],
    ])
  })

  it('writes nothing when the groups of the dish cannot be read', async () => {
    const fetcher = stub({
      [DISH_URL]: () => new Response(null, { status: 500 }),
      [SAVE_URL]: saved,
    })
    await expect(saveGroup(SALSA_INPUT, 'd1')).rejects.toMatchObject({ kind: 'server' })
    expect(puts(fetcher)).toEqual([])
  })
})

describe('removeGroup', () => {
  it('takes the group off every dish that has it and keeps their other groups', async () => {
    const fetcher = stub({
      [DISH_URL]: detail([SALSA, EXTRAS]),
      'GET /api/v1/admin/products/d2': detail([SALSA]),
      [SAVE_URL]: saved,
      'PUT /api/v1/products/d2/modifiers': saved,
    })
    await removeGroup(SHARED)
    expect(puts(fetcher)).toEqual([
      ['/api/v1/products/d1/modifiers', { groups: [EXTRAS_INPUT] }],
      ['/api/v1/products/d2/modifiers', { groups: [] }],
    ])
  })

  it('raises the failure of any of the dishes', async () => {
    stub({ [DISH_URL]: detail([SALSA]), [SAVE_URL]: saved })
    await expect(removeGroup(SHARED)).rejects.toMatchObject({ kind: 'server' })
  })
})
