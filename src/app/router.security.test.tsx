// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'
import { getSession, SESSION_TTL_MS, signIn, signOut } from '../features/auth/session'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

// Security requirements as tests (ISO 27001 A.8.26): access control on the client routes.

afterEach(() => {
  cleanup()
  signOut()
  vi.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

describe('[SEC] REQ-ROUTE: protected content is never shown to a signed-out visitor', () => {
  it.each(['/dashboard', '/dashboard/', '/dashboard?x=1', '/dashboard#top'])(
    'keeps %s out of reach',
    async (path) => {
      const router = createMemoryRouter(routes, { initialEntries: [path] })
      render(<RouterProvider router={router} />)

      await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
      expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
      expect(screen.queryByText('Dashboard')).toBeNull()
    },
  )

  it('sends an unknown path to the login page, not to protected content', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard/secret'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
  })
})

describe('[SEC] REQ-SESSION-2: a signed-in visitor cannot reach the login form again', () => {
  it('shows the dashboard, and no sign-in fields, at the login address', async () => {
    signIn(SESSION)
    const router = createMemoryRouter(routes, { initialEntries: ['/api/v1/staff/auth/login'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(screen.queryByLabelText('Contraseña')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('[SEC] REQ-SESSION-3: an expired session opens no protected route', () => {
  it.each(['/dashboard', '/api/v1/staff/auth/login'])(
    'sends a visitor with an expired session from %s to the login form',
    async (path) => {
      signIn(SESSION)
      const now = Date.now()
      vi.spyOn(Date, 'now').mockReturnValue(now + SESSION_TTL_MS)
      const router = createMemoryRouter(routes, { initialEntries: [path] })
      render(<RouterProvider router={router} />)

      await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
      expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
      expect(getSession()).toBeNull()
    },
  )
})

describe('[SEC] REQ-SESSION: the session lives in memory only', () => {
  it('writes nothing to localStorage, sessionStorage or cookies when signing in', () => {
    const cookies = document.cookie

    signIn(SESSION)

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).toBe(cookies)
    expect(getSession()).toEqual(SESSION)
  })

  it('never writes the session data to the page', async () => {
    signIn(SESSION)
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })
    expect(document.body.innerHTML).not.toContain(SESSION.user.email)
    expect(document.body.innerHTML).not.toContain(SESSION.staff.venueId)
  })

  it('does not trust a flag planted in the browser storage', async () => {
    localStorage.setItem('signedIn', 'true')
    sessionStorage.setItem('signedIn', 'true')
    document.cookie = 'signedIn=true'
    const router = createMemoryRouter(routes, { initialEntries: ['/dashboard'] })
    render(<RouterProvider router={router} />)

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(router.state.location.pathname).toBe('/api/v1/staff/auth/login')
  })
})
