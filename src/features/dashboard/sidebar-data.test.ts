import { describe, expect, it, vi } from 'vitest'
import type { DashboardApi } from './api/client'
import { loadSidebarData } from './sidebar-data'

vi.mock('./stock/stock-api', () => ({ loadStock: vi.fn() }))
import { loadStock } from './stock/stock-api'

const row = (status: string) => ({ status })

function fakeApi(overrides: Partial<DashboardApi> = {}): DashboardApi {
  return {
    venueStatus: vi.fn().mockResolvedValue({ acceptingOrders: true }),
    orders: vi
      .fn()
      .mockResolvedValue({ items: [row('new'), row('preparing'), row('ready'), row('paid')] }),
    ...overrides,
  } as unknown as DashboardApi
}

describe('loadSidebarData', () => {
  it('counts the active orders and the stock items under their minimum', async () => {
    vi.mocked(loadStock).mockResolvedValue([
      { below_min: true, archived_at: null },
      { below_min: true, archived_at: '2026-01-01' },
      { below_min: false, archived_at: null },
    ] as never)

    const data = await loadSidebarData(fakeApi(), ['orders.view', 'stock.manage'])

    expect(data).toEqual({ accepting: true, counts: { orders: 3, stock: 1 } })
  })

  it('skips the orders and the stock when the visitor lacks their permissions', async () => {
    const api = fakeApi()

    const data = await loadSidebarData(api, [])

    expect(api.orders).not.toHaveBeenCalled()
    expect(loadStock).not.toHaveBeenCalled()
    expect(data.counts).toEqual({})
  })

  it('leaves out whatever fails to load', async () => {
    vi.mocked(loadStock).mockRejectedValue(new Error('down'))
    const api = fakeApi({
      venueStatus: vi.fn().mockRejectedValue(new Error('down')),
      orders: vi.fn().mockRejectedValue(new Error('down')),
    })

    const data = await loadSidebarData(api, ['orders.view', 'stock.adjust'])

    expect(data).toEqual({ accepting: undefined, counts: {} })
  })
})
