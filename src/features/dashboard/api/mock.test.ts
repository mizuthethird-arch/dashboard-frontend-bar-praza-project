import { describe, expect, it } from 'vitest'
import { createDashboardApi } from './client'
import { createMockServer } from './mock'

describe('the mock dashboard client', () => {
  it('draws the demo day from the design: five orders, one of them late', async () => {
    const api = createDashboardApi('mock')

    const [report, orders] = await Promise.all([api.today(), api.orders()])

    expect((await api.venueStatus()).demoMode).toBe(true)
    expect(report.orders.total).toBe(5)
    expect(orders.items.map((order) => order.number)).toEqual([44, 43, 42, 41, 40])
    expect(orders.items.find((order) => order.number === 42)?.isLate).toBe(true)
  })

  it('pauses for 15 minutes, then resumes', async () => {
    const api = createDashboardApi('mock')

    const paused = await api.pause('15m')
    expect(paused.paused).toBe(true)
    expect(paused.pause?.until).not.toBeNull()

    const resumed = await api.resume()
    expect(resumed.paused).toBe(false)
    expect(resumed.pause).toBeNull()
  })

  it('pauses for the rest of the day with no end time', async () => {
    const paused = await createDashboardApi('mock').pause('rest_of_day')

    expect(paused.paused).toBe(true)
    expect(paused.pause?.until).toBeNull()
  })

  it('leaves the setting that accepts orders on during a pause, as the venue service does', async () => {
    const api = createDashboardApi('mock')

    const answers = [await api.pause('15m'), await api.venueStatus(), await api.resume()]

    expect(answers.map(({ acceptingOrders, paused }) => ({ acceptingOrders, paused }))).toEqual([
      { acceptingOrders: true, paused: true },
      { acceptingOrders: true, paused: true },
      { acceptingOrders: true, paused: false },
    ])
  })

  it('keeps an availability change and lists it in the products', async () => {
    const api = createDashboardApi('mock')
    const before = await api.products()
    const target = before.items.find((product) => product.isAvailable)
    if (!target) throw new Error('the demo menu has an available product')

    await api.setAvailability(target.id, false)

    const after = await api.products()
    expect(after.items.find((product) => product.id === target.id)?.isAvailable).toBe(false)
  })

  it('filters the products by category and keeps the design’s category counts', async () => {
    const api = createDashboardApi('mock')

    const all = await api.products()
    const raciones = await api.products('raciones')

    expect(all.categories.map((category) => category.slug)).toEqual([
      'raciones',
      'bocadillos',
      'postres',
      'bebidas',
    ])
    expect(raciones.items.map((product) => product.name)).toEqual([
      'Pulpo á feira',
      'Tortilla de patatas',
      'Pimientos de Padrón',
      'Croquetas de jamón',
      'Empanada de bonito',
    ])
  })

  it('shows the design’s minimum preparation time', async () => {
    expect(await createDashboardApi('mock').settings()).toEqual({ minPrepMinutes: 20 })
  })

  it('uses the signed-in demo owner, who holds every permission', async () => {
    const me = await createDashboardApi('mock').me()

    expect(me.role).toBe('owner')
    expect(me.permissions).toContain('orders.pause')
    expect(me.permissions).toContain('products.soldout')
  })

  it('refuses a change to a dish the menu does not have, and a change that is not yes or no', async () => {
    const api = createDashboardApi('mock')
    const server = createMockServer()

    await expect(api.setAvailability('p-unknown', false)).rejects.toMatchObject({ kind: 'server' })
    const refused = await server.fetch('/api/v1/products/p-pulpo/availability', {
      method: 'PATCH',
      body: JSON.stringify({ is_available: 'yes' }),
    })
    expect(refused?.status).toBe(422)
  })
})

describe('the mock server’s routes', () => {
  it('answers 404 to an address it does not serve', async () => {
    const response = await createMockServer().fetch('/api/v1/unknown/place')

    expect(response?.status).toBe(404)
  })
})
