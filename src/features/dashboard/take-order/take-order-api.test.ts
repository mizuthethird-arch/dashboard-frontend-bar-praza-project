// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import {
  LUNCH,
  MENU,
  MENU_WITH_CHOICES,
  RAXO,
  refusal,
  stubTakeOrderApi,
  TICKET,
  ZONES,
} from '../../../test/take-order-api'
import {
  addLines,
  loadMenu,
  loadTables,
  loadTickets,
  markServed,
  openTicket,
  removeLine,
  sendToKitchen,
} from './take-order-api'

afterEach(() => vi.unstubAllGlobals())

describe('take order api', () => {
  it('loads the open tickets, the menu and the active tables', async () => {
    stubTakeOrderApi()
    expect(await loadTickets()).toHaveLength(2)
    expect((await loadMenu()).map((category) => category.slug)).toEqual(['raciones', 'bebidas'])
    expect(await loadTables()).toEqual([{ id: 'tb4', label: 'Mesa 4', zone: 'Terraza' }])
    expect(MENU.categories).toHaveLength(2)
    expect(ZONES.zones).toHaveLength(1)
  })

  it('refuses answers that do not match the contract', async () => {
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': json({ tickets: [{ id: 1 }] }) })
    await expect(loadTickets()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': json({}) })
    await expect(loadTickets()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'GET /api/v1/menu': json({ categories: [{ slug: 1 }] }) })
    await expect(loadMenu()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': () => new Response('null') })
    await expect(loadTickets()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'GET /api/v1/menu': () => new Response('null') })
    await expect(loadMenu()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': () => new Response('<html>') })
    await expect(loadTickets()).rejects.toMatchObject({ kind: 'contract' })
    stubTakeOrderApi({ 'POST /api/v1/staff/orders': json({ nope: true }, 201) })
    await expect(openTicket({ channel: 'bar' }, 'k')).rejects.toMatchObject({ kind: 'contract' })
  })

  it('raises the error of a refused read or write', async () => {
    stubTakeOrderApi({ 'GET /api/v1/staff/orders': () => new Response(null, { status: 403 }) })
    await expect(loadTickets()).rejects.toMatchObject({ kind: 'forbidden' })
    stubTakeOrderApi({
      'POST /api/v1/orders/t1/send-to-kitchen': () => new Response(null, { status: 500 }),
    })
    await expect(sendToKitchen('t1')).rejects.toMatchObject({ kind: 'server' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    await expect(loadMenu()).rejects.toMatchObject({ kind: 'network' })
  })

  it('answers the ticket, or the refusal code of a 409 or 404', async () => {
    stubTakeOrderApi()
    expect(await sendToKitchen('t1')).toMatchObject({ kind: 'ok' })
    expect(await markServed('t2', 'l2')).toMatchObject({ kind: 'ok' })
    expect(await removeLine('t1', 'l1', 1)).toMatchObject({ kind: 'ok' })
    expect(await addLines('t1', [{ variant_id: 'v', qty: 1 }], 'k')).toMatchObject({ kind: 'ok' })
    stubTakeOrderApi({ 'POST /api/v1/orders/t1/send-to-kitchen': refusal(409, 'nothing_to_send') })
    expect(await sendToKitchen('t1')).toEqual({ kind: 'refused', code: 'nothing_to_send' })
    stubTakeOrderApi({
      'POST /api/v1/orders/t1/send-to-kitchen': () => new Response(null, { status: 404 }),
    })
    expect(await sendToKitchen('t1')).toEqual({ kind: 'refused', code: 'not_found' })
    stubTakeOrderApi({
      'POST /api/v1/orders/t1/send-to-kitchen': () => new Response('x', { status: 409 }),
    })
    expect(await sendToKitchen('t1')).toEqual({ kind: 'refused', code: 'conflict' })
    expect(TICKET.id).toBe('t1')
  })
})

describe('dishes with choices and combos', () => {
  const MENU_URL = 'GET /api/v1/menu'

  it('gives each dish its groups, and none from a service that does not know them', async () => {
    stubTakeOrderApi({ [MENU_URL]: json(MENU_WITH_CHOICES) })
    const dishes = (await loadMenu()).flatMap((category) => category.items)
    expect(dishes.find((dish) => dish.id === 'p4')?.modifier_groups).toEqual(RAXO.modifier_groups)
    expect(dishes.find((dish) => dish.id === 'p1')?.modifier_groups).toEqual([])
  })

  it('adds the combos as one more category, each course a group with one choice', async () => {
    stubTakeOrderApi({ [MENU_URL]: json(MENU_WITH_CHOICES) })
    const last = (await loadMenu()).at(-1)
    expect(last).toMatchObject({ slug: 'menus', name: 'Menús y combos' })
    expect(last?.items).toHaveLength(1)
    const [lunch] = last?.items ?? []
    expect(lunch).toMatchObject({
      id: 'b1',
      name: 'Menú del día',
      is_available: true,
      variants: [{ id: 'b1', name: 'Menú del día', price_cents: 1350 }],
    })
    expect(lunch?.modifier_groups).toMatchObject([
      {
        name: 'Primero',
        min_choices: 1,
        max_choices: 1,
        modifiers: [
          { id: 'o-caldo', name: 'Caldo', price_delta_cents: 0, is_available: true },
          { id: 'o-pulpo', name: 'Pulpo', price_delta_cents: 300, is_available: false },
        ],
      },
      { name: 'Segundo', min_choices: 1, max_choices: 1, modifiers: [{ id: 'o-raxo' }] },
    ])
  })

  it('has no category for the combos when there are none', async () => {
    stubTakeOrderApi({ [MENU_URL]: json({ ...MENU, bundles: [] }) })
    expect((await loadMenu()).map((category) => category.slug)).toEqual(['raciones', 'bebidas'])
  })

  it.each([
    ['groups that are not a list', { categories: [menuOf({ modifier_groups: 'x' })] }],
    ['a group without options', { categories: [menuOf({ modifier_groups: [{ id: 'g' }] })] }],
    ['combos that are not a list', { ...MENU, bundles: 'x' }],
    ['a combo without courses', { ...MENU, bundles: [{ ...LUNCH, courses: null }] }],
  ])('refuses a menu with %s', async (_name, menu) => {
    stubTakeOrderApi({ [MENU_URL]: json(menu) })
    await expect(loadMenu()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('sends the chosen options as ids and never a price', async () => {
    const fetcher = stubTakeOrderApi()
    await addLines('t1', [{ variant_id: 'v-raxo', qty: 1, modifiers: ['m-dulce'] }], 'k')
    const body = JSON.parse(String(fetcher.mock.calls.at(-1)?.[1]?.body))
    expect(body).toEqual({ items: [{ variant_id: 'v-raxo', qty: 1, modifiers: ['m-dulce'] }] })
  })
})

function menuOf(extra: object) {
  return { slug: 'carnes', name: 'Carnes', items: [{ ...RAXO, ...extra }] }
}

describe('the offers of a size', () => {
  const OFFER = {
    price_cents: 500,
    days: [6],
    starts_at: '12:00',
    ends_at: '24:00',
    channels: ['bar'],
  }
  const menuWith = (offers: unknown) =>
    json({
      categories: [
        menuOf({ variants: [{ id: 'v-croq', name: 'Ración', price_cents: 650, offers }] }),
      ],
    })

  it('keeps them', async () => {
    stubTakeOrderApi({ 'GET /api/v1/menu': menuWith([OFFER]) })
    expect((await loadMenu())[0]?.items[0]?.variants[0]?.offers).toEqual([OFFER])
  })

  it.each([
    ['that are not a list', 'x'],
    ['without a price', [{ ...OFFER, price_cents: null }]],
  ])('refuses offers %s', async (_name, offers) => {
    stubTakeOrderApi({ 'GET /api/v1/menu': menuWith(offers) })
    await expect(loadMenu()).rejects.toMatchObject({ kind: 'contract' })
  })
})
