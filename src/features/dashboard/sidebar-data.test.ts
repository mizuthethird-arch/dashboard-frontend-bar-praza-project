import { describe, expect, it, vi } from 'vitest'
import type { DashboardApi } from './api/client'
import { loadSidebarCounts } from './sidebar-data'

vi.mock('./stock/stock-api', () => ({ loadStock: vi.fn() }))
import { loadStock } from './stock/stock-api'

const row = (status: string) => ({ status })

function fakeApi(overrides: Partial<DashboardApi> = {}): DashboardApi {
  return {
    orders: vi
      .fn()
      .mockResolvedValue({ items: [row('new'), row('preparing'), row('ready'), row('paid')] }),
    ...overrides,
  } as unknown as DashboardApi
}

describe('loadSidebarCounts', () => {
  it('counts the active orders and the stock items under their minimum', async () => {
    vi.mocked(loadStock).mockResolvedValue([
      { below_min: true, archived_at: null },
      { below_min: true, archived_at: '2026-01-01' },
      { below_min: false, archived_at: null },
    ] as never)

    const counts = await loadSidebarCounts(fakeApi(), ['orders.view', 'stock.manage'])

    expect(counts).toEqual({ orders: 3, stock: 1 })
  })

  it('skips the orders and the stock when the visitor lacks their permissions', async () => {
    const api = fakeApi()

    const counts = await loadSidebarCounts(api, [])

    expect(api.orders).not.toHaveBeenCalled()
    expect(loadStock).not.toHaveBeenCalled()
    expect(counts).toEqual({})
  })

  it('leaves out whatever fails to load', async () => {
    vi.mocked(loadStock).mockRejectedValue(new Error('down'))
    const api = fakeApi({
      orders: vi.fn().mockRejectedValue(new Error('down')),
    })

    const counts = await loadSidebarCounts(api, ['orders.view', 'stock.adjust'])

    expect(counts).toEqual({})
  })
})
