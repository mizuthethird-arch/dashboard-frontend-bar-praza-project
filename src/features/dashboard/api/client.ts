import { send } from '../../../shared/api/http'
import {
  parseHours,
  parseMe,
  parseOrders,
  parseProducts,
  parseReportsToday,
  parseSettings,
  parseVenueStatus,
  type Duration,
  type Hours,
  type Me,
  type OrdersPage,
  type ProductsPage,
  type ReportsToday,
  type Settings,
  type VenueStatus,
} from './contracts'
import { ApiError, unauthorizedError } from '../../../shared/api/errors'
import { createMockServer, DEMO_NOW, type Transport } from './mock'

export type { Transport } from './mock'
export { ApiError, type ApiErrorKind } from '../../../shared/api/errors'

export type DashboardApi = {
  today(): Promise<ReportsToday>
  venueStatus(): Promise<VenueStatus>
  pause(duration: Duration): Promise<VenueStatus>
  resume(): Promise<VenueStatus>
  orders(limit?: number): Promise<OrdersPage>
  products(category?: string): Promise<ProductsPage>
  setAvailability(id: string, isAvailable: boolean): Promise<void>
  hours(): Promise<Hours>
  settings(): Promise<Settings>
  me(): Promise<Me>
}

/** The live staff API through the shared fetch: session cookies, CSRF on writes, timeouts. */
export const liveTransport: Transport = (path, init) => send(path, init)

async function call(transport: Transport, path: string, init?: RequestInit): Promise<Response> {
  const response = await transport(path, init).catch(() => null)
  if (!response) throw new ApiError('network')
  if (response.status === 401) throw unauthorizedError()
  if (response.status === 403) throw new ApiError('forbidden')
  if (!response.ok) throw new ApiError('server')
  return response
}

async function read<T>(
  transport: Transport,
  path: string,
  parse: (body: unknown) => T,
  init?: RequestInit,
): Promise<T> {
  const response = await call(transport, path, init)
  const body: unknown = await response.json().catch(() => {
    throw new ApiError('contract')
  })
  try {
    return parse(body)
  } catch {
    throw new ApiError('contract')
  }
}

const JSON_HEADERS = { 'Content-Type': 'application/json' }

/**
 * The dashboard's calls. "live" goes to the staff API; "mock" answers from the demo day in memory,
 * through the same parsers, on the demo day's clock. A transport can be given to stand in for the network.
 */
export function createDashboardApi(
  mode: 'live' | 'mock',
  transport: Transport = mode === 'mock' ? createMockServer().fetch : liveTransport,
  now: () => number = mode === 'mock' ? () => DEMO_NOW : Date.now,
): DashboardApi {
  return {
    today: () => read(transport, '/api/v1/reports/today', parseReportsToday),
    venueStatus: () => read(transport, '/api/v1/venue/status', parseVenueStatus),
    pause: (duration) =>
      read(transport, '/api/v1/venue/pause', parseVenueStatus, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ duration }),
      }),
    resume: () => read(transport, '/api/v1/venue/pause', parseVenueStatus, { method: 'DELETE' }),
    orders: (limit = 5) =>
      read(transport, `/api/v1/orders?period=today&limit=${limit}`, (body) =>
        parseOrders(body, now()),
      ),
    products: (category) =>
      read(
        transport,
        category
          ? `/api/v1/admin/products?category=${encodeURIComponent(category)}`
          : '/api/v1/admin/products',
        parseProducts,
      ),
    setAvailability: async (id, isAvailable) => {
      await call(transport, `/api/v1/products/${encodeURIComponent(id)}/availability`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({ is_available: isAvailable }),
      })
    },
    hours: () => read(transport, '/api/v1/venue/hours', parseHours),
    settings: () => read(transport, '/api/v1/venue/settings', parseSettings),
    me: () => read(transport, '/api/v1/staff/auth/me', parseMe),
  }
}
