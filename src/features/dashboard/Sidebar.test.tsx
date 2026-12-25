// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render as renderPlain, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { removeScrollIntoView, stubScrollIntoView } from '../../test/scroll-into-view'
import { Sidebar } from './Sidebar'
import { visibleNav, NAV_ITEMS } from './nav'
import { ALL_PERMISSIONS } from './api/permissions'
import { DASHBOARD_ROUTE, DEVICES_ROUTE, STOCK_ROUTE, TEAM_ROUTE } from '../auth/routes'

const render = (ui: ReactElement) => renderPlain(ui, { wrapper: MemoryRouter })

afterEach(() => {
  cleanup()
  removeScrollIntoView()
})

const OWNER = {
  staffId: 'staff-owner',
  hasPin: true,
  displayName: 'Ana Ruiz',
  role: 'owner',
  roleName: 'Propietaria',
  permissions: ALL_PERMISSIONS,
}
const FLOOR = {
  staffId: 'staff-floor',
  hasPin: true,
  displayName: 'Lucía Pérez',
  role: 'floor',
  roleName: 'Sala y barra',
  permissions: [
    'orders.view',
    'orders.take',
    'products.soldout',
    'console.status',
    'payments.collect',
  ],
}
const KITCHEN = {
  staffId: 'staff-kitchen',
  hasPin: true,
  displayName: 'Iria Vidal',
  role: 'kitchen',
  roleName: 'Cocina',
  permissions: ['orders.view', 'products.soldout', 'console.status'],
}

describe('the sidebar navigation', () => {
  it('shows every item to the owner, with Resumen as the page the visitor is on', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    for (const item of NAV_ITEMS) {
      expect(screen.getAllByText(item.label).length).toBeGreaterThan(0)
    }
    const current = screen.getByText('Resumen').closest('[aria-current]')
    expect(current?.getAttribute('aria-current')).toBe('page')
  })

  it('brings the current item of the main navigation into view', () => {
    const { scroll } = stubScrollIntoView()
    render(<Sidebar current={STOCK_ROUTE} me={OWNER} onLogout={() => {}} />)
    const main = within(screen.getByRole('navigation', { name: 'Principal' }))
    expect(scroll.mock.contexts).toEqual([main.getByRole('link', { current: 'page' })])
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'center' })
  })

  it('brings it into view when the visitor is known after the first render', () => {
    const { scroll } = stubScrollIntoView()
    const { rerender } = render(
      <Sidebar current={STOCK_ROUTE} me={undefined} onLogout={() => {}} />,
    )
    expect(scroll).not.toHaveBeenCalled()
    rerender(<Sidebar current={STOCK_ROUTE} me={OWNER} onLogout={() => {}} />)
    expect(scroll).toHaveBeenCalledOnce()
  })

  it('hides the items the visitor has no permission for', () => {
    const floorLabels = visibleNav(FLOOR.permissions).map((item) => item.label)
    expect(floorLabels).toContain('Pedidos')
    expect(floorLabels).toContain('Tomar pedido (móvil)')
    expect(floorLabels).not.toContain('Informes')
    expect(floorLabels).not.toContain('Personal y ajustes')

    const kitchenLabels = visibleNav(KITCHEN.permissions).map((item) => item.label)
    expect(kitchenLabels).not.toContain('Tomar pedido (móvil)')
    expect(kitchenLabels).not.toContain('Carta y productos')
  })

  it('draws every item the owner sees as a link, with no Próximamente left', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    expect(screen.queryByText('Próximamente')).toBeNull()
    expect(document.querySelector('[aria-disabled]')).toBeNull()
    const stock = screen.getByText('Stock').closest('a') as HTMLAnchorElement
    expect(stock.getAttribute('href')).toBe(STOCK_ROUTE)
  })

  it('moves between pages without reloading the app', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    const stock = screen.getByText('Stock').closest('a') as HTMLAnchorElement
    const notPrevented = fireEvent.click(stock)
    expect(notPrevented).toBe(false)
  })

  it('shows the PRAZA BAR wordmark, not the logo image, linked to the dashboard', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    expect(screen.queryByRole('img')).toBeNull()
    const brand = screen.getByRole('link', { name: 'Bar Praza, ir a Resumen' })
    expect(brand.textContent).toBe('PRAZABAR')
    expect(brand.getAttribute('href')).toBe(
      screen.getByText('Resumen').closest('a')?.getAttribute('href'),
    )
  })

  it('shows the Pedidos abiertos tag only while the bar accepts orders', () => {
    const { rerender } = render(
      <Sidebar current={DASHBOARD_ROUTE} me={OWNER} accepting onLogout={() => {}} />,
    )
    expect(screen.getByText('Pedidos abiertos')).toBeTruthy()

    rerender(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} accepting={false} onLogout={() => {}} />)
    expect(screen.queryByText('Pedidos abiertos')).toBeNull()
    expect(screen.getByText('Pedidos pausados')).toBeTruthy()

    rerender(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)
    expect(screen.queryByText(/Pedidos (abiertos|pausados)/)).toBeNull()
  })

  it('shows a count badge on the items that have a count above zero', () => {
    render(
      <Sidebar
        current={DASHBOARD_ROUTE}
        me={OWNER}
        counts={{ orders: 12, stock: 3, customers: 0 }}
        onLogout={() => {}}
      />,
    )

    expect(screen.getByText('Pedidos').closest('a')?.textContent).toBe('Pedidos12')
    expect(screen.getByText('Stock').closest('a')?.textContent).toBe('Stock3')
    expect(screen.getByText('Clientes').closest('a')?.textContent).toBe('Clientes')
    expect(screen.getByText('Resumen').closest('a')?.textContent).toBe('Resumen')
  })
})

describe('the current page in the sidebar', () => {
  it('marks only the page the visitor is on', () => {
    render(<Sidebar current="/ajustes/dispositivos" me={OWNER} onLogout={() => {}} />)

    const settings = screen.getByText('Personal y ajustes').closest('a')
    expect(settings?.getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('Resumen').closest('a')?.hasAttribute('aria-current')).toBe(false)
  })

  it('links Personal y ajustes to the team page', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    expect(screen.getByText('Personal y ajustes').closest('a')?.getAttribute('href')).toBe(
      TEAM_ROUTE,
    )
  })

  it('keeps Personal y ajustes marked on the team page and on the devices page', () => {
    const { unmount } = render(<Sidebar current={TEAM_ROUTE} me={OWNER} onLogout={() => {}} />)
    expect(screen.getByText('Personal y ajustes').closest('a')?.getAttribute('aria-current')).toBe(
      'page',
    )
    unmount()

    render(<Sidebar current={DEVICES_ROUTE} me={OWNER} onLogout={() => {}} />)
    expect(screen.getByText('Personal y ajustes').closest('a')?.getAttribute('aria-current')).toBe(
      'page',
    )
  })
})

describe('the sidebar footer', () => {
  it('shows the name and the role of the signed-in visitor', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={FLOOR} onLogout={() => {}} />)

    expect(screen.getByText('Lucía Pérez')).toBeTruthy()
    expect(screen.getByText('Sala y barra')).toBeTruthy()
  })

  it('shows a name with markup in it as plain text', () => {
    render(
      <Sidebar
        current={DASHBOARD_ROUTE}
        me={{ ...OWNER, displayName: '<b>Ana</b>' }}
        onLogout={() => {}}
      />,
    )

    expect(screen.getByText('<b>Ana</b>')).toBeTruthy()
  })

  it('calls the sign-out once per press', () => {
    const onLogout = vi.fn()
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={onLogout} />)

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))

    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('aligns every navigation item to the left, live or inactive', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)

    for (const item of visibleNav(OWNER.permissions)) {
      const entry = screen.getAllByText(item.label)[0].closest('a, button')
      expect(entry?.className, item.label).toContain('text-left')
    }
  })

  it('names the three groups of the design, and drops a group the visitor has nothing in', () => {
    const { unmount } = render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)
    for (const caption of ['Hoy', 'Carta y almacén', 'El bar']) {
      expect(screen.getByText(caption)).toBeTruthy()
    }
    unmount()
    render(<Sidebar current={DASHBOARD_ROUTE} me={KITCHEN} onLogout={() => {}} />)
    expect(screen.queryByText('Carta y almacén')).toBeNull()
    expect(screen.queryByText('El bar')).toBeNull()
  })

  it('draws a decorative icon before every item, active or not', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)
    for (const label of ['Resumen', 'Carta y productos', 'Stock', 'Consola en vivo']) {
      const item = screen.getByText(label).closest('a, button') as HTMLElement
      expect(item.querySelector('svg[aria-hidden="true"]')).toBeTruthy()
    }
  })

  it('shows the visitor in an orange avatar with their initial', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)
    const avatar = screen.getByText('A')
    expect(avatar.className).toContain('bg-naranja')
    expect(avatar.className).toContain('rounded-pill')
  })
})

describe('the sidebar footer', () => {
  it('carries the theme toggle', () => {
    render(<Sidebar current={DASHBOARD_ROUTE} me={OWNER} onLogout={() => {}} />)
    expect(screen.getByRole('button', { name: /Activar modo/ })).toBeTruthy()
  })
})
