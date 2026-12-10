// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { EXIT_MS } from './exit-motion'
import { StaffShell } from './StaffShell'
import type { Me } from './api/contracts'
import type { Resource } from './use-resource'

const ME: Me = {
  staffId: 'staff-1',
  hasPin: true,
  displayName: 'Ana Ruiz',
  role: 'owner',
  roleName: 'Propietaria',
  permissions: ['staff.manage'],
}
const LOADED: Resource<Me> = {
  data: ME,
  error: undefined,
  loading: false,
  reload: () => undefined,
  update: () => undefined,
}

function renderGuarded(permissions: string[], needs: string, loading = false) {
  const me: Resource<Me> = loading
    ? { ...LOADED, data: undefined, loading: true }
    : { ...LOADED, data: { ...ME, permissions } }
  const router = createMemoryRouter(
    [
      {
        path: DASHBOARD_ROUTE,
        element: (
          <StaffShell current={DASHBOARD_ROUTE} me={me} compact={false} needs={needs}>
            <main>
              <p>Contenido</p>
            </main>
          </StaffShell>
        ),
      },
    ],
    { initialEntries: [DASHBOARD_ROUTE] },
  )
  render(<RouterProvider router={router} />)
}

const OTHER_ROUTE = '/otra'

function renderShell(compact: boolean) {
  const shell = (
    <StaffShell current={DASHBOARD_ROUTE} me={LOADED} compact={compact}>
      <main>
        <p>Contenido</p>
        <Link to={OTHER_ROUTE}>Ir a otra</Link>
      </main>
    </StaffShell>
  )
  const router = createMemoryRouter(
    [
      { path: DASHBOARD_ROUTE, element: shell },
      { path: OTHER_ROUTE, element: shell },
    ],
    { initialEntries: [DASHBOARD_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const stubMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduce }))
const menu = () => screen.queryByRole('dialog', { name: 'Menú principal' })
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Menú' }))

beforeEach(() => {
  stubMotion(true)
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.removeAttribute('style')
})

describe('the phone frame of the signed-in pages', () => {
  it('opens the menu, and Cerrar menú closes it and gives the focus back to Menú', () => {
    renderShell(true)

    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    expect(screen.getByRole('dialog', { name: 'Menú principal' })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cerrar menú' }))

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))

    expect(screen.queryByRole('dialog', { name: 'Menú principal' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menú' }))
  })

  it('keeps Tab inside the open menu: from its last control, the theme toggle, it returns to the first', () => {
    renderShell(true)
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const last = screen.getByRole('button', { name: /Activar modo/ })
    last.focus()

    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Menú principal' }), { key: 'Tab' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cerrar menú' }))
  })

  it('leaves other keys alone in the open menu', () => {
    renderShell(true)
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))

    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Menú principal' }), { key: 'Enter' })

    expect(screen.getByRole('dialog', { name: 'Menú principal' })).toBeTruthy()
  })
})

describe('the phone menu drawer', () => {
  it('opens again after it was closed, with and without motion', () => {
    vi.useFakeTimers()
    stubMotion(false)
    renderShell(true)

    for (let time = 0; time < 3; time++) {
      openMenu()
      expect(menu()).toBeTruthy()
      expect(menu()?.getAttribute('data-leaving')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))
      act(() => vi.advanceTimersByTime(EXIT_MS))
      expect(menu()).toBeNull()
    }
  })

  it('slides in, and slides out before it goes away', () => {
    vi.useFakeTimers()
    stubMotion(false)
    renderShell(true)

    openMenu()
    expect(menu()?.getAttribute('data-motion')).toBe('drawer')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))

    expect(menu()?.getAttribute('data-leaving')).toBe('true')
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(menu()).toBeNull()
  })

  it('closes at once with reduced motion', () => {
    renderShell(true)
    openMenu()

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))

    expect(menu()).toBeNull()
  })

  it('freezes the page while open and frees it when closed', () => {
    renderShell(true)
    expect(document.body.style.position).toBe('')

    openMenu()
    expect(document.body.style.position).toBe('fixed')

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))
    expect(document.body.style.position).toBe('')
  })

  it('closes when the overlay is tapped, but not when the menu itself is', () => {
    renderShell(true)
    openMenu()

    fireEvent.click(screen.getByRole('navigation', { name: 'Principal' }))
    expect(menu()).toBeTruthy()

    fireEvent.click(screen.getByTestId('menu-overlay'))
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menú' }))
  })

  it('ignores Menú while the menu slides out, and still opens afterwards', () => {
    vi.useFakeTimers()
    stubMotion(false)
    renderShell(true)
    openMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }))

    openMenu()
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(menu()).toBeNull()

    openMenu()
    act(() => vi.advanceTimersByTime(EXIT_MS))
    expect(menu()).toBeTruthy()
  })

  it('closes with Menú while open', () => {
    renderShell(true)
    openMenu()

    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))

    expect(menu()).toBeNull()
  })

  it('closes with Escape and gives the focus back to Menú', () => {
    renderShell(true)
    openMenu()

    fireEvent.keyDown(menu() as HTMLElement, { key: 'Escape' })

    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menú' }))
  })

  it('closes when the route changes, and can open on the next page', () => {
    const router = renderShell(true)
    openMenu()

    act(() => {
      void router.navigate(OTHER_ROUTE)
    })

    expect(menu()).toBeNull()
    expect(document.body.style.position).toBe('')
    openMenu()
    expect(menu()).toBeTruthy()
  })

  it('traps Tab backwards from the first control to the last', () => {
    renderShell(true)
    openMenu()
    screen.getByRole('button', { name: 'Cerrar menú' }).focus()

    fireEvent.keyDown(menu() as HTMLElement, { key: 'Tab', shiftKey: true })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Activar modo/ }))
  })
})

describe('the desktop frame of the signed-in pages', () => {
  it('shows the sidebar beside the content, with no menu button', () => {
    renderShell(false)

    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeTruthy()
    expect(screen.getByText('Contenido')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Menú' })).toBeNull()
  })
})

describe('a page that needs a permission', () => {
  it('shows its content to a visitor who has the permission', () => {
    renderGuarded(['staff.manage'], 'staff.manage')

    expect(screen.getByText('Contenido')).toBeTruthy()
  })

  it('says there is no access, with a way back, to a visitor who lacks it', () => {
    renderGuarded(['orders.view'], 'staff.manage')

    expect(screen.queryByText('Contenido')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Sin acceso' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Volver al resumen' }).getAttribute('href')).toBe(
      DASHBOARD_ROUTE,
    )
  })

  it('does not say there is no access while the visitor is still loading', () => {
    renderGuarded([], 'staff.manage', true)

    expect(screen.queryByRole('heading', { name: 'Sin acceso' })).toBeNull()
  })
})
