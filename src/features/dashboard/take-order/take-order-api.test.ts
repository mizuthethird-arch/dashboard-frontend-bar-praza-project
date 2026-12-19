// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../../test/bar-api'
import { MENU, refusal, stubTakeOrderApi, TICKET, ZONES } from '../../../test/take-order-api'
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
