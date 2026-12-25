// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import {
  ASSISTANT_ROUTE,
  CUSTOMERS_ROUTE,
  FLAGS_ROUTE,
  LOGIN_ROUTE,
  KEYS_ROUTE,
  CHANNELS_ROUTE,
  INTEGRATIONS_ROUTE,
  MY_TIME_ROUTE,
  REVIEWS_ROUTE,
  ORDERS_ROUTE,
  PROTECTED_ROUTES,
  PURCHASES_INVOICES_ROUTE,
  PURCHASES_PRICES_ROUTE,
  PURCHASES_ROUTE,
  REPORTS_FORECAST_ROUTE,
  REPORTS_MARGINS_ROUTE,
  STOCK_ROUTE,
  TABLES_ROUTE,
  RESERVATIONS_ROUTE,
  GUESTS_ROUTE,
  GIFT_CARDS_ROUTE,
  TAKE_ORDER_ROUTE,
  TIMECLOCK_ROUTE,
} from '../features/auth/routes'
import { stubStaffApi } from '../test/stub-staff-api'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const SECTIONS = [
  [ORDERS_ROUTE, '/pedidos', 'Pedidos', ['orders.view']],
  [STOCK_ROUTE, '/stock', 'Stock', ['stock.adjust']],
  [PURCHASES_ROUTE, '/compras', 'Pedidos a proveedores', ['procurement.manage']],
  [REPORTS_MARGINS_ROUTE, '/informes/margenes', 'Costes y márgenes', ['reports.view']],
  [REPORTS_FORECAST_ROUTE, '/informes/prevision', 'Previsión de demanda', ['reports.view']],
  [PURCHASES_INVOICES_ROUTE, '/compras/facturas', 'Facturas de proveedor', ['procurement.manage']],
  [PURCHASES_PRICES_ROUTE, '/compras/precios', 'Precios de compra', ['procurement.manage']],
  [ASSISTANT_ROUTE, '/inteligencia/asistente', 'Asistente IA', ['catalog.manage']],
  [TABLES_ROUTE, '/mesas', 'Mesas y QR', ['settings.manage']],
  [RESERVATIONS_ROUTE, '/reservas', 'Reservas', ['reservations.manage']],
  [GUESTS_ROUTE, '/reservas/eventos', 'Eventos y lista de espera', ['reservations.manage']],
  [GIFT_CARDS_ROUTE, '/crecimiento/tarjetas-regalo', 'Tarjetas regalo', ['growth.manage']],
  [TAKE_ORDER_ROUTE, '/tomar-pedido', 'Tomar pedido', ['orders.take']],
  [TIMECLOCK_ROUTE, '/turnos', 'Registro de jornada', ['schedule.manage']],
  [CHANNELS_ROUTE, '/canales', 'Canales', ['integrations.manage']],
  [KEYS_ROUTE, '/ajustes/claves-api', 'Claves API', ['integrations.manage', 'settings.manage']],
  [
    INTEGRATIONS_ROUTE,
    '/ajustes/integraciones',
    'Integraciones',
    ['integrations.manage', 'settings.manage'],
  ],
  [FLAGS_ROUTE, '/ajustes/funciones', 'Funciones y tareas', ['settings.manage']],
  [REVIEWS_ROUTE, '/opiniones', 'Opiniones', ['reports.view']],
  [MY_TIME_ROUTE, '/mi-jornada', 'Mi jornada', ['timeclock.self']],
] as const

describe('the sidebar section routes', () => {
  it.each(SECTIONS)('serves %s at its address under the sign-in guard', (route, path) => {
    expect(route).toBe(path)
    expect(PROTECTED_ROUTES).toContain(route)
  })

  it.each(SECTIONS)('sends a signed-out visitor from %s to the login page', async (route) => {
    stubStaffApi()
    const router = open(route)
    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it.each(SECTIONS)(
    'opens %s to a visitor with its permission',
    async (route, _path, title, held) => {
      stubStaffApi({ signedIn: true, permissions: held })
      open(route)
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy()
    },
  )

  it.each(SECTIONS)('shows Sin acceso on %s to a visitor without its permission', async (route) => {
    stubStaffApi({ signedIn: true, permissions: ['content.manage'] })
    const router = open(route)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(route)
  })

  it('guards a page built before the sections in the loader too', async () => {
    stubStaffApi({ signedIn: true, permissions: ['orders.view'] })
    open(CUSTOMERS_ROUTE)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: 'Clientes' })).toBeNull()
  })
})
