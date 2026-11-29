// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DASHBOARD_ROUTE } from '../auth/routes'
import { StaffShell } from './StaffShell'
import type { Me } from './api/contracts'
import type { Resource } from './use-resource'

const ME: Me = { displayName: 'Ana Ruiz', role: 'owner', permissions: ['staff.manage'] }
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

function renderShell(compact: boolean) {
  const router = createMemoryRouter(
    [
      {
        path: DASHBOARD_ROUTE,
        element: (
          <StaffShell current={DASHBOARD_ROUTE} me={LOADED} compact={compact}>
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

afterEach(cleanup)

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

  it('keeps Tab inside the open menu: from its last control it returns to the first', () => {
    renderShell(true)
    fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
    const last = screen.getByRole('button', { name: 'Cerrar sesión' })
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
