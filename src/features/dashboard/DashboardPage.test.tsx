// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DashboardPage } from './DashboardPage'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from '../auth/routes'

const BUTTON = 'Cerrar sesión (prueba)'

function renderDashboard() {
  const router = createMemoryRouter(
    [
      { path: DASHBOARD_ROUTE, element: <DashboardPage /> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [DASHBOARD_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('DashboardPage test sign-out button', () => {
  it('draws a button that says it is for testing', () => {
    renderDashboard()

    expect(screen.getByRole('button', { name: BUTTON })).toBeTruthy()
  })

  it('posts to the logout endpoint and then goes to the login page', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const router = renderDashboard()

    fireEvent.click(screen.getByRole('button', { name: BUTTON }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/logout')
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
  })

  it('still goes to the login page when the logout cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    const router = renderDashboard()

    fireEvent.click(screen.getByRole('button', { name: BUTTON }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('ignores a second press while the sign-out is in flight', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    renderDashboard()

    const button = screen.getByRole('button', { name: BUTTON }) as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(button)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })
})
