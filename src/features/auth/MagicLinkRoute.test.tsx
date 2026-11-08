// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { MagicLinkRoute } from './MagicLinkRoute'
import { magicLinkLoader } from './magic-route'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, MAGIC_LINK_ROUTE, CONSOLE_ROUTE } from './routes'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const session = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

// Sets the page's address the way a link opens it, then renders the route inside a router.
function openLink(hash: string) {
  window.history.replaceState(null, '', `/auth/magic${hash}`)
  const router = createMemoryRouter(
    [
      { path: MAGIC_LINK_ROUTE, element: <MagicLinkRoute />, loader: magicLinkLoader },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
      { path: DASHBOARD_ROUTE, element: <p>Dashboard page</p> },
      { path: CONSOLE_ROUTE, element: <p>Console page</p> },
    ],
    { initialEntries: [MAGIC_LINK_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('MagicLinkRoute', () => {
  it('shows that it is signing in while the link is checked', async () => {
    answer(() => new Promise<Response>(() => {}))
    openLink('#token=abc123')

    expect((await screen.findByRole('status')).textContent).toBe('Entrando…')
  })

  it('removes the token from the address before the check finishes', async () => {
    answer(() => new Promise<Response>(() => {}))
    openLink('#token=abc123')

    await waitFor(() => expect(window.location.hash).toBe(''))
    expect(window.location.href).not.toContain('abc123')
  })

  it('checks the token once, even when React runs the effect twice', async () => {
    const fetchMock = answer(json(200, session('kitchen')))
    openLink('#token=abc123')

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('sends the kitchen and the floor to the console', async () => {
    answer(json(200, session('kitchen')))
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(CONSOLE_ROUTE))
  })

  it('sends the owner to the dashboard', async () => {
    answer(json(200, session('owner')))
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('does not send a visitor with a role it does not know into the panel', async () => {
    answer(json(200, session('bartender')))
    const router = openLink('#token=abc123')

    expect(await screen.findByText('Esta cuenta no tiene acceso al panel')).toBeTruthy()
    expect(router.state.location.pathname).toBe(MAGIC_LINK_ROUTE)
  })

  it('shows an expired or used link, with a button to ask for a new one', async () => {
    answer(json(410))
    openLink('#token=abc123')

    expect(await screen.findByText('Este enlace ha caducado o ya se usó.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pedir un enlace nuevo' })).toBeTruthy()
  })

  it('shows an invalid link, with a button back to the sign-in', async () => {
    answer(json(400))
    const router = openLink('#token=abc123')

    expect(await screen.findByText('Enlace no válido.')).toBeTruthy()
    screen.getByRole('button', { name: 'Volver al inicio de sesión' }).click()
    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('shows the no-access state for a 403', async () => {
    answer(json(403))
    openLink('#token=abc123')

    expect(await screen.findByText('Esta cuenta no tiene acceso al panel')).toBeTruthy()
  })

  it('shows the unavailable message when the API cannot be reached', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    openLink('#token=abc123')

    expect(
      await screen.findByText(
        'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
      ),
    ).toBeTruthy()
  })

  it('shows an invalid link when the address has no token, and asks nothing of the API', async () => {
    const fetchMock = answer(json(200, session('owner')))
    openLink('')

    expect(await screen.findByText('Enlace no válido.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
