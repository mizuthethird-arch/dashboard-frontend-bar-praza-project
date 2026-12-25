// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DashboardPage } from './DashboardPage'
import { DashboardServices, type DashboardServicesValue } from './api/services'
import { createDashboardApi, type Transport } from './api/client'
import { createMockServer, type MockOptions } from './api/mock'
import { ALL_PERMISSIONS } from './api/permissions'
import type { StreamEvent } from './console-stream'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from '../auth/routes'

type Harness = {
  services: DashboardServicesValue
  server: ReturnType<typeof createMockServer>
  emit: (event: StreamEvent) => void
}

function harness(options: MockOptions = {}, wrap?: (base: Transport) => Transport): Harness {
  const server = createMockServer(options)
  const base: Transport = (path, init) => server.fetch(path, init)
  const api = createDashboardApi('mock', wrap ? wrap(base) : base)
  let listener: ((event: StreamEvent) => void) | null = null
  return {
    services: {
      api,
      connect: ({ onEvent }) => {
        listener = onEvent
        return () => {
          listener = null
        }
      },
    },
    server,
    emit: (event) => listener?.(event),
  }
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
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [DASHBOARD_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

function option(dialog: HTMLElement, name: string): HTMLElement {
  return within(dialog).getByRole('button', { name })
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 768px'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the dashboard, Hoy en la praza', () => {
  it('shows the heading, the day, the demo label and the KPI figures from the design', async () => {
    renderPage(harness().services)

    expect(await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })).toBeTruthy()
    expect(await screen.findByText('LUNES 19 OCT · DATOS DE DEMOSTRACIÓN')).toBeTruthy()
    expect(await screen.findByText('71,50 €')).toBeTruthy()
    expect(await screen.findByText('14,30 €')).toBeTruthy()
    expect(await screen.findByText('2 nuevos · 2 en curso')).toBeTruthy()
    expect(await screen.findByText('Pendiente del recuento de 7 días')).toBeTruthy()
  })

  it('shows the late order in red with its time, and each state as its badge', async () => {
    renderPage(harness().services)

    expect(
      await screen.findByText(
        (_, element) => element?.tagName === 'SPAN' && element.textContent === '21:10 · retrasado',
      ),
    ).toBeTruthy()
    expect(screen.getByText('retrasado').className).toContain('text-vino')
    expect((await screen.findAllByText('NUEVO')).length).toBe(2)
    expect(await screen.findByText('PREPARANDO')).toBeTruthy()
    expect(await screen.findByText('LISTO')).toBeTruthy()
    expect(await screen.findByText('Recogido')).toBeTruthy()
  })

  it('draws a skeleton and no figure while the answers are on their way', () => {
    const never = new Promise<never>(() => {})
    const h = harness()
    const api = { ...h.services.api, today: () => never }
    renderPage({ ...h.services, api })

    expect(document.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0)
    expect(screen.queryByText('71,50 €')).toBeNull()
  })

  it('shows an empty message when no order has come in today', async () => {
    const h = harness()
    h.server.clearOrders()
    renderPage(h.services)

    expect(await screen.findByText('Aún no hay pedidos hoy')).toBeTruthy()
  })

  it('shows an empty message for a category with no dishes', async () => {
    renderPage(harness().services)
    await screen.findByText('Pulpo á feira')

    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'postres' } })

    expect(await screen.findByText('No hay platos en esta categoría')).toBeTruthy()
  })

  it('renders hostile names as plain text, never as markup', async () => {
    const h = harness()
    h.server.addOrder({ customer_name: '<img src=x onerror=alert(1)>' })
    renderPage(h.services)

    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })
})

describe('pausing and resuming orders', () => {
  it('pauses for 15 minutes, the badge and button change, and resume restores them', async () => {
    renderPage(harness().services)
    await screen.findByText('PEDIDOS ABIERTOS')

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar pedidos' }))
    fireEvent.click(option(screen.getByRole('dialog', { name: 'Pausar pedidos' }), '15 min'))

    expect(await screen.findByText(/PEDIDOS PAUSADOS · hasta \d\d:\d\d/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reanudar pedidos' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Reanudar pedidos' }))

    expect(await screen.findByText('PEDIDOS ABIERTOS')).toBeTruthy()
  })

  it('ignores a second press on an option while the first is in flight', async () => {
    const h = harness()
    const pause = vi.spyOn(h.services.api, 'pause')
    renderPage(h.services)
    await screen.findByText('PEDIDOS ABIERTOS')

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar pedidos' }))
    const dialog = screen.getByRole('dialog', { name: 'Pausar pedidos' })
    fireEvent.click(option(dialog, 'Resto del día'))
    fireEvent.click(option(dialog, 'Resto del día'))

    expect(await screen.findByText(/PEDIDOS PAUSADOS · resto del día/)).toBeTruthy()
    expect(pause).toHaveBeenCalledTimes(1)
  })

  it('keeps the dialog open with a message when the pause cannot be reached, and Escape returns focus', async () => {
    const h = harness(
      {},
      (base) => async (path, init) => (init?.method === 'POST' ? null : base(path, init)),
    )
    renderPage(h.services)
    await screen.findByText('PEDIDOS ABIERTOS')

    const trigger = await screen.findByRole('button', { name: 'Pausar pedidos' })
    fireEvent.click(trigger)
    fireEvent.click(option(screen.getByRole('dialog', { name: 'Pausar pedidos' }), '30 min'))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('PEDIDOS ABIERTOS')).toBeTruthy()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })

  it('does not show the pause button without the orders.pause permission', async () => {
    const h = harness({ permissions: ALL_PERMISSIONS.filter((key) => key !== 'orders.pause') })
    renderPage(h.services)
    await screen.findByText('Ana Ruiz')
    await screen.findByText('PEDIDOS ABIERTOS')

    expect(screen.queryByRole('button', { name: 'Pausar pedidos' })).toBeNull()
  })
})

describe('the Disponible toggle in the carta', () => {
  it('marks an item sold out straight away and keeps the change when it is saved', async () => {
    renderPage(harness().services)
    const box = (await screen.findByRole('checkbox', {
      name: 'Disponible: Pulpo á feira',
    })) as HTMLInputElement
    await waitFor(() => expect((box as HTMLInputElement).disabled).toBe(false))

    fireEvent.click(box)

    await waitFor(() => expect((box as HTMLInputElement).checked).toBe(false))
  })

  it('puts the box back and says so when the change cannot be saved', async () => {
    const h = harness(
      {},
      (base) => async (path, init) => (path.includes('/availability') ? null : base(path, init)),
    )
    renderPage(h.services)
    const box = (await screen.findByRole('checkbox', {
      name: 'Disponible: Pulpo á feira',
    })) as HTMLInputElement
    await waitFor(() => expect((box as HTMLInputElement).disabled).toBe(false))

    fireEvent.click(box)

    expect(await screen.findByRole('alert')).toBeTruthy()
    await waitFor(() => expect(box.checked).toBe(true))
  })

  it('ignores a second click while the change is in flight', async () => {
    const h = harness()
    const update = vi.spyOn(h.services.api, 'setAvailability')
    renderPage(h.services)
    const box = await screen.findByRole('checkbox', { name: 'Disponible: Pulpo á feira' })
    await waitFor(() => expect((box as HTMLInputElement).disabled).toBe(false))

    fireEvent.click(box)
    fireEvent.click(box)

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
  })

  it('is disabled without the products.soldout permission', async () => {
    const h = harness({ permissions: ALL_PERMISSIONS.filter((key) => key !== 'products.soldout') })
    renderPage(h.services)
    await screen.findByText('Ana Ruiz')
    const box = (await screen.findByRole('checkbox', {
      name: 'Disponible: Pulpo á feira',
    })) as HTMLInputElement

    expect(box.disabled).toBe(true)
  })

  it('marks a dish with no stock AGOTADO', async () => {
    renderPage(harness().services)

    expect(await screen.findByText('AGOTADO')).toBeTruthy()
  })
})

describe('live updates from the console stream', () => {
  it('adds a new order to the list without a reload', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    h.server.addOrder({ number: 45, customer_name: 'Lola', status: 'new' })
    act(() => h.emit({ type: 'order.created' }))

    expect(await screen.findByText('#45', undefined, { timeout: 2000 })).toBeTruthy()
  })

  it('does not reload anything for a console alert', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    h.server.addOrder({ number: 46, customer_name: 'Rosa', status: 'new' })
    act(() => h.emit({ type: 'alert.raised', data: { kind: 'late_order', order_id: 'o44' } }))
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(screen.queryByText('#46')).toBeNull()
  })

  it('does not reload anything for the call of a table', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    h.server.addOrder({ number: 46, customer_name: 'Rosa', status: 'new' })
    act(() => h.emit({ type: 'table.called', data: { table_label: '4', kind: 'waiter' } }))
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(screen.queryByText('#46')).toBeNull()
  })

  it('does not reload anything for a failed print', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    h.server.addOrder({ number: 46, customer_name: 'Rosa', status: 'new' })
    act(() => h.emit({ type: 'print.failed', data: { error: 'paper_out', pending_jobs: 1 } }))
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(screen.queryByText('#46')).toBeNull()
  })

  it('shows a toast for a low rating', async () => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    act(() => h.emit({ type: 'alert.raised', data: { kind: 'low_rating', number: 44, rating: 2 } }))

    const toast = screen.getByText('El pedido #44 ha recibido una valoración de 2 de 5.')
    expect(toast.closest('[data-toast]')).toBeTruthy()
  })

  it.each([
    ['no number', { kind: 'low_rating', rating: 2 }],
    ['no rating', { kind: 'low_rating', number: 44 }],
    ['a number as text', { kind: 'low_rating', number: '44', rating: 2 }],
    ['a rating as text', { kind: 'low_rating', number: 44, rating: '2' }],
  ])('shows nothing for a low rating with %s', async (_name, data) => {
    const h = harness()
    renderPage(h.services)
    await screen.findByText('#44')

    act(() => h.emit({ type: 'alert.raised', data }))

    expect(screen.queryByText(/ha recibido una valoración/)).toBeNull()
  })
})

describe('the states of each block', () => {
  it('shows an inline retry for the block that failed, and keeps the other blocks', async () => {
    let failing = true
    const h = harness(
      {},
      (base) => async (path, init) =>
        failing && path.includes('/orders') ? null : base(path, init),
    )
    renderPage(h.services)

    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    expect(await screen.findByText('71,50 €')).toBeTruthy()

    failing = false
    fireEvent.click(retry)

    expect(await screen.findByText('#44')).toBeTruthy()
  })

  it('tells the visitor a block is not theirs to see, with no retry', async () => {
    const h = harness(
      {},
      (base) => async (path, init) =>
        path.includes('/reports/today') ? new Response(null, { status: 403 }) : base(path, init),
    )
    renderPage(h.services)

    expect(await screen.findByText('No tienes permiso para ver los datos de hoy.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('does not ask for the day figures when the role cannot view reports', async () => {
    const asked: string[] = []
    const h = harness({ permissions: ['orders.view'] }, (base) => async (path, init) => {
      asked.push(path)
      return base(path, init)
    })
    renderPage(h.services)

    expect(await screen.findByText('No tienes permiso para ver los datos de hoy.')).toBeTruthy()
    expect(asked.some((path) => path.includes('/reports/today'))).toBe(false)
  })

  it('asks for the day figures when the role can view reports', async () => {
    const asked: string[] = []
    const h = harness(
      { permissions: ['orders.view', 'reports.view'] },
      (base) => async (path, init) => {
        asked.push(path)
        return base(path, init)
      },
    )
    renderPage(h.services)

    expect(await screen.findByText('Pedidos hoy')).toBeTruthy()
    await waitFor(() => expect(asked.some((path) => path.includes('/reports/today'))).toBe(true))
  })
})

describe('signing out from the sidebar', () => {
  it('posts to the logout endpoint and then goes to the login page', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const router = renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])).toContain(
      '/api/v1/staff/auth/logout',
    )
  })

  it('stays on the page with a message when the logout is not confirmed, and does not announce it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    const router = renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('No se pudo cerrar la sesión. Inténtalo de nuevo.')).toBeTruthy()
    expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE)
  })
})

describe('the dashboard viewport', () => {
  it('is exactly one screen tall and never scrolls as a whole', async () => {
    renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    const page = screen.getByRole('main').parentElement as HTMLElement
    expect(page.className).toContain('h-dvh')
    expect(page.className).toContain('overflow-hidden')
    expect(page.className).not.toContain('min-h-dvh')
  })

  it('scrolls the content inside its own container', async () => {
    renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    const main = screen.getByRole('main')
    expect(main.className).toContain('overflow-y-auto')
    expect(main.className).toContain('min-h-0')
  })

  it('anchors screen-reader-only elements inside the scrolling container, so the window itself never scrolls', async () => {
    renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    expect(screen.getByRole('main').className).toContain('relative')
  })

  it('fixes the sidebar to the screen height, with no scroller of its own', async () => {
    renderPage(harness().services)
    await screen.findByText('Ana Ruiz')

    const sidebar = screen.getByRole('complementary')
    expect(sidebar.className).toContain('h-dvh')
    expect(sidebar.className).not.toContain('overflow-y-auto')
    expect(sidebar.className).not.toContain('min-h-0')
  })

  it('keeps the phone header fixed above the scrolling content', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }))
    renderPage(harness().services)
    const main = await screen.findByRole('main')

    const page = main.parentElement as HTMLElement
    expect(page.className).toContain('flex-col')
    expect(main.className).toContain('flex-1')
  })
})
