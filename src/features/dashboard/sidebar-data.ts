import type { DashboardApi } from './api/client'
import { loadStock } from './stock/stock-api'

export type SidebarData = {
  accepting: boolean | undefined
  counts: Partial<Record<string, number>>
}

const ACTIVE_ORDERS = ['new', 'preparing', 'ready']

async function orNothing<T>(load: () => Promise<T>): Promise<T | undefined> {
  try {
    return await load()
  } catch {
    return undefined
  }
}

/**
 * Loads what the sidebar shows beside the menu: whether the bar accepts orders, the active orders
 * and the stock items under their minimum. Whatever fails or is not permitted is left out.
 */
export async function loadSidebarData(
  api: DashboardApi,
  permissions: readonly string[],
): Promise<SidebarData> {
  const canSeeOrders = permissions.includes('orders.view')
  const canSeeStock = permissions.includes('stock.adjust') || permissions.includes('stock.manage')
  const [status, orders, stock] = await Promise.all([
    orNothing(() => api.venueStatus()),
    canSeeOrders ? orNothing(() => api.orders(100)) : undefined,
    canSeeStock ? orNothing(() => loadStock()) : undefined,
  ])
  const counts: SidebarData['counts'] = {}
  if (orders) counts.orders = orders.items.filter((o) => ACTIVE_ORDERS.includes(o.status)).length
  if (stock) counts.stock = stock.filter((item) => item.below_min && !item.archived_at).length
  return { accepting: status?.acceptingOrders, counts }
}
