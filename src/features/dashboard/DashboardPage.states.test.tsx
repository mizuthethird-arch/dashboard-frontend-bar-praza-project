// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DashboardPage } from './DashboardPage'
import { DashboardServices, type DashboardServicesValue } from './api/services'
import { createDashboardApi, type Transport } from './api/client'
import { createMockServer, type MockOptions } from './api/mock'
import type { StreamEvent } from './console-stream'
import { DASHBOARD_ROUTE } from '../auth/routes'

function harness(options: MockOptions = {}, wrap?: (base: Transport) => Transport) {
  const server = createMockServer(options)
  const base: Transport = (path, init) => server.fetch(path, init)
  const api = createDashboardApi('mock', wrap ? wrap(base) : base)
  let listener: ((event: StreamEvent) => void) | null = null
  const services: DashboardServicesValue = {
    api,
    connect: ({ onEvent }) => {
      listener = onEvent
      return () => {
        listener = null
      }
    },
  }
  return { services, server, emit: (event: StreamEvent) => listener?.(event) }
}

function renderPage(services: DashboardServicesValue) {
  const router = createMemoryRouter(
    [
      {
        path: DASHBOARD_ROUTE,
        element: (
          <DashboardServices.Provider value={services}>
            <DashboardPage />
          </DashboardServices.Provider>
        ),
      },
    ],
    { initialEntries: [DASHBOARD_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

function stubWidth(compact: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px') ? !compact : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => stubWidth(false))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the phone layout', () => {
  it('opens the menu as a drawer with the sidebar, and closes it on Escape', async () => {
    stubWidth(true)
    renderPage(harness().services)

    const menu = await screen.findByRole('button', { name: 'Menú' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(menu)
    expect(screen.getByRole('button', { name: 'Menú' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeTruthy()

    fireEvent.keyDown(document.getElementById('menu-principal') as HTMLElement, { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull())
  })

  it('shows one full-width pause control at the bottom, and pauses from it', async () => {
    stubWidth(true)
    renderPage(harness().services)

    const control = await screen.findByRole('button', { name: 'Pausar pedidos' })
    expect(screen.getAllByRole('button', { name: 'Pausar pedidos' })).toHaveLength(1)
    expect(control.className).toContain('w-full')

    fireEvent.click(control)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '15 min' }))

    expect(await screen.findByText(/PEDIDOS PAUSADOS · hasta/)).toBeTruthy()
  })
})

describe('a block that fails on its own', () => {
  it('shows the figures block with a retry and keeps the rest of the page', async () => {
    let failing = true
    const h = harness(
      {},
      (base) => async (path, init) =>
        failing && path.includes('/reports/today')
          ? new Response(null, { status: 500 })
          : base(path, init),
    )
    renderPage(h.services)

    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.getByText('No se pudo cargar. Inténtalo de nuevo.')).toBeTruthy()
    expect(await screen.findByText('#44')).toBeTruthy()

    failing = false
    fireEvent.click(retry)

    expect(await screen.findByText('5')).toBeTruthy()
  })

  it('tells the visitor the session has ended, with no retry, when the orders are refused as unauthorized', async () => {
    const h = harness(
      {},
      (base) => async (path, init) =>
        path.includes('/orders') ? new Response(null, { status: 401 }) : base(path, init),
    )
    renderPage(h.services)

    expect(await screen.findByText('La sesión ha caducado.')).toBeTruthy()
    expect(screen.queryAllByRole('button', { name: 'Reintentar' })).toHaveLength(0)
  })

  it('says the venue status is not theirs to see when it is refused, and shows no pause control', async () => {
    const h = harness(
      {},
      (base) => async (path, init) =>
        path.includes('/venue/status') ? new Response(null, { status: 403 }) : base(path, init),
    )
    renderPage(h.services)

    expect(
      await screen.findByText('No tienes permiso para ver el estado de los pedidos.'),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pausar pedidos' })).toBeNull()
  })

  it('retries the carta when its dishes cannot be read', async () => {
    let failing = true
    const h = harness(
      {},
      (base) => async (path, init) =>
        failing && path.includes('/admin/products')
          ? new Response(null, { status: 500 })
          : base(path, init),
    )
    renderPage(h.services)

    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    failing = false
    fireEvent.click(retry)

    expect(await screen.findByText('Pulpo á feira')).toBeTruthy()
  })

  it('retries the hours when they cannot be read', async () => {
    let failing = true
    const h = harness(
      {},
      (base) => async (path, init) =>
        failing && path.includes('/venue/hours') ? null : base(path, init),
    )
    renderPage(h.services)

    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    failing = false
    fireEvent.click(retry)

    expect(await screen.findByText('Lun–Jue')).toBeTruthy()
  })

  it('shows the app share once WhatsApp has been counted for seven days', async () => {
    renderPage(harness({ whatsappReady: true }).services)

    expect(await screen.findByText('42 %')).toBeTruthy()
    expect(await screen.findByText('Últimos 7 días')).toBeTruthy()
  })
})

describe('a pause that cannot be lifted', () => {
  it('says so in a toast and keeps the pause in place', async () => {
    const h = harness(
      {},
      (base) => async (path, init) => (init?.method === 'DELETE' ? null : base(path, init)),
    )
    renderPage(h.services)

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar pedidos' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '15 min' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reanudar pedidos' }))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reanudar pedidos' })).toBeTruthy()
  })
})

describe('the live events', () => {
  it('shows a pause made elsewhere when the venue status event arrives', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('PEDIDOS ABIERTOS')

    await h.server.fetch('/api/v1/venue/pause', {
      method: 'POST',
      body: JSON.stringify({ duration: '30m' }),
    })
    act(() => h.emit({ type: 'venue.status' }))

    expect(
      await screen.findByText(/PEDIDOS PAUSADOS · hasta/, undefined, { timeout: 2000 }),
    ).toBeTruthy()
  })

  it('reads everything again when the feed asks for a resync', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('PEDIDOS ABIERTOS')

    await h.server.fetch('/api/v1/venue/pause', {
      method: 'POST',
      body: JSON.stringify({ duration: '30m' }),
    })
    act(() => h.emit({ type: 'resync' }))

    expect(
      await screen.findByText(/PEDIDOS PAUSADOS · hasta/, undefined, { timeout: 2000 }),
    ).toBeTruthy()
  })

  it('shows a dish that was sold out elsewhere when the availability event arrives', async () => {
    const h = harness()
    renderPage(h.services)
    const box = (await screen.findByRole('checkbox', {
      name: 'Disponible: Pulpo á feira',
    })) as HTMLInputElement
    expect(box.checked).toBe(true)

    await h.server.fetch('/api/v1/products/p-pulpo/availability', {
      method: 'PATCH',
      body: JSON.stringify({ is_available: false }),
    })
    act(() => h.emit({ type: 'menu.availability' }))

    await waitFor(() => expect(box.checked).toBe(false), { timeout: 2000 })
  })

  it('refetches once for a burst of order events', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const h = harness()
    const orders = vi.spyOn(h.services.api, 'orders')
    renderPage(h.services)
    await vi.waitFor(() => expect(orders).toHaveBeenCalledTimes(2))

    act(() => {
      h.emit({ type: 'order.created' })
      h.emit({ type: 'order.status_changed' })
      h.emit({ type: 'order.items_sent' })
      h.emit({ type: 'order.created' })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })

    expect(orders).toHaveBeenCalledTimes(3)
  })

  it('stops refetching once the page has left', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const h = harness()
    const orders = vi.spyOn(h.services.api, 'orders')
    renderPage(h.services)
    await vi.waitFor(() => expect(orders).toHaveBeenCalledTimes(1))

    act(() => h.emit({ type: 'order.created' }))
    cleanup()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })

    expect(orders).toHaveBeenCalledTimes(1)
  })
})

describe('signing out', () => {
  it('sends the sign-out once, however often the button is pressed', async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(
      async () => new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    const button = screen.getByRole('button', { name: 'Cerrar sesión' })
    fireEvent.click(button)
    fireEvent.click(button)

    await screen.findByText(/404/)
    const signOuts = fetchMock.mock.calls.filter(([url]) => url.endsWith('/staff/auth/logout'))
    expect(signOuts).toHaveLength(1)
  })
})

describe('the remaining states', () => {
  it('closes a notice when its close control is pressed', async () => {
    const h = harness(
      {},
      (base) => async (path, init) => (path.includes('/availability') ? null : base(path, init)),
    )
    renderPage(h.services)
    const box = (await screen.findByRole('checkbox', {
      name: 'Disponible: Pulpo á feira',
    })) as HTMLInputElement
    await waitFor(() => expect(box.disabled).toBe(false))
    fireEvent.click(box)
    await screen.findByRole('alert')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull(), { timeout: 3000 })
  })

  it('shows a dash when the app share is ready but has no figure', async () => {
    const h = harness({}, (base) => async (path, init) => {
      if (!path.includes('/reports/today')) return base(path, init)
      const body = {
        business_date: '2026-10-19',
        orders: { total: 0, new: 0, in_progress: 0, ready: 0, collected: 0, cancelled: 0 },
        app_sales_cents: 0,
        revenue_cents: 0,
        average_ticket_cents: 0,
        app_vs_whatsapp: { status: 'ready', days_counted: 7, days_required: 7, app_pct: null },
      }
      return new Response(JSON.stringify(body), { status: 200 })
    })
    renderPage(h.services)

    expect((await screen.findAllByText('—')).length).toBeGreaterThan(0)
    expect(screen.queryByText('0 %')).toBeNull()
  })

  it('closes the pause dialog on Escape and keeps it open for any other key', async () => {
    renderPage(harness().services)
    fireEvent.click(await screen.findByRole('button', { name: 'Pausar pedidos' }))
    const dialog = screen.getByRole('dialog', { name: 'Pausar pedidos' })

    fireEvent.keyDown(dialog, { key: 'Enter' })
    expect(screen.getByRole('dialog', { name: 'Pausar pedidos' })).toBeTruthy()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('the phone carta', () => {
  it('shows the first three dishes, and the rest only on the desktop', async () => {
    stubWidth(true)
    renderPage(harness().services)

    expect(await screen.findByText('Pimientos de Padrón')).toBeTruthy()
    expect(screen.queryByText('Croquetas de jamón')).toBeNull()
  })
})

describe('the sidebar profile and the hours while settings load', () => {
  it('offers a retry in the sidebar when the signed-in profile cannot be read, and shows no menu items before it is known', async () => {
    let failing = true
    const h = harness(
      {},
      (base) => async (path, init) =>
        failing && path.includes('/staff/auth/me')
          ? new Response(null, { status: 500 })
          : base(path, init),
    )
    renderPage(h.services)

    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.queryByRole('link', { name: 'Pedidos' })).toBeNull()

    failing = false
    fireEvent.click(retry)

    expect(await screen.findByText('Ana Ruiz')).toBeTruthy()
  })

  it('keeps the hours on screen with a placeholder row while the preparation time is still loading', async () => {
    const h = harness(
      {},
      (base) => async (path, init) =>
        path.includes('/venue/settings') ? new Promise<Response>(() => {}) : base(path, init),
    )
    renderPage(h.services)

    expect(await screen.findByText('Lun–Jue')).toBeTruthy()
    expect(screen.queryByText('20 minutos')).toBeNull()
  })
})
