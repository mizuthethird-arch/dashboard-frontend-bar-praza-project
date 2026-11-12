// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { stubStaffApi } from '../test/stub-staff-api'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

// Security requirements as tests (ISO 27001 A.8.26): access control on the client routes.

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

describe('[SEC] REQ-ROUTE: protected content is never shown to a signed-out visitor', () => {
  it.each(['/dashboard', '/dashboard/', '/dashboard?x=1', '/dashboard#top'])(
    'keeps %s out of reach',
    async (path) => {
      stubStaffApi()
      const router = createMemoryRouter(routes, { initialEntries: [path] })
      render(<RouterProvider router={router} />)

      await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
      expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
      expect(screen.queryByText('Hoy en la praza')).toBeNull()
    },
  )

  it('sends an unknown path to the login page, not to protected content', async () => {
    stubStaffApi()
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard/secret'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
  })
})

describe('[SEC] REQ-SESSION-2: a signed-in visitor cannot reach the login form again', () => {
  it('shows the dashboard, and no sign-in fields, at the login address', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/api/v1/staff/auth/login'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })
    expect(screen.queryByLabelText('Contraseña')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('[SEC] REQ-SESSION-3: a session the API has ended opens no protected route', () => {
  it.each(['/dashboard', '/api/v1/staff/auth/login'])(
    'sends a visitor whose session the API has ended from %s to the login form',
    async (path) => {
      stubStaffApi({ signedIn: false })
      const router = createMemoryRouter(routes, { initialEntries: [path] })
      render(<RouterProvider router={router} />)

      await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
      expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
    },
  )
})

describe('[SEC] REQ-SESSION: the API is the only source of truth', () => {
  it('writes nothing to localStorage or sessionStorage while the guards run', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('never writes the session data to the page', async () => {
    stubStaffApi({ signedIn: true })
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Hoy en la praza' })
    expect(document.body.innerHTML).not.toContain(SESSION.user.email)
    expect(document.body.innerHTML).not.toContain(SESSION.staff.venueId)
  })

  it('does not trust a flag planted in the browser storage', async () => {
    stubStaffApi()
    localStorage.setItem('signedIn', 'true')
    sessionStorage.setItem('signedIn', 'true')
    document.cookie = 'signedIn=true'
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
  })
})
