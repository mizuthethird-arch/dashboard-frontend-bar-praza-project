// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { GoogleCallbackRoute } from './GoogleCallbackRoute'
import { googleCallbackLoader } from './google-callback'
import { GOOGLE_ATTEMPT_KEY } from './google-sign-in'
import { CONSOLE_ROUTE, DASHBOARD_ROUTE, GOOGLE_CALLBACK_ROUTE, LOGIN_ROUTE } from './routes'

const ATTEMPT = { state: 'state-1', nonce: 'nonce-1', verifier: 'v'.repeat(43) }
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'
const RATE_LIMIT = 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.'
const NO_ACCESS = 'Esta cuenta no está en el equipo'
const FAILED = 'No pudimos iniciar sesión con Google. Inténtalo de nuevo.'
const AUTHORIZE = 'https://idp.example.test/oauth2/authorize'
const CANCELLED = 'Acceso con Google cancelado'

// This build has Google sign-in on, and the page's leave is recorded by assign.
function stubLeaving() {
  vi.stubEnv('VITE_GOOGLE_AUTHORIZE_URL', AUTHORIZE)
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1')
}

function leaveWith(assign: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('location', { ...window.location, origin: 'https://panel.example.test', assign })
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

// Opens the callback the way the provider redirects back, then renders the route in a router.
function openCallback(query: string, { strict = false }: { strict?: boolean } = {}) {
  window.history.replaceState(null, '', `${GOOGLE_CALLBACK_ROUTE}${query}`)
  const router = createMemoryRouter(
    [
      {
        path: GOOGLE_CALLBACK_ROUTE,
        element: <GoogleCallbackRoute />,
        loader: googleCallbackLoader,
      },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
      { path: DASHBOARD_ROUTE, element: <p>Dashboard page</p> },
      { path: CONSOLE_ROUTE, element: <p>Console page</p> },
    ],
    { initialEntries: [`${GOOGLE_CALLBACK_ROUTE}${query}`] },
  )
  const tree = <RouterProvider router={router} />
  render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  return router
}

function answer(response: () => Response | Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(async () => response())
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const posts = (fetchMock: ReturnType<typeof answer>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')

beforeEach(() => {
  sessionStorage.setItem(GOOGLE_ATTEMPT_KEY, JSON.stringify(ATTEMPT))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('GoogleCallbackRoute', () => {
  it('shows the return screen while the code is exchanged', async () => {
    answer(() => new Promise<Response>(() => {}))
    openCallback('?code=code-1&state=state-1')

    expect(await screen.findByRole('heading', { name: 'Volviendo de Google' })).toBeTruthy()
    expect((await screen.findByRole('status')).textContent).toBe('Comprobando tu cuenta…')
    expect(screen.getByRole('img', { name: 'Comprobando cuenta' })).toBeTruthy()
  })

  it('removes the code and the state from the address before the exchange finishes', async () => {
    answer(() => new Promise<Response>(() => {}))
    openCallback('?code=code-1&state=state-1')

    await waitFor(() => expect(window.location.search).toBe(''))
    expect(window.location.pathname).toBe(GOOGLE_CALLBACK_ROUTE)
  })

  it('exchanges the code exactly once, under StrictMode, which runs effects twice', async () => {
    const fetchMock = answer(() => json(200, profile('owner')))
    openCallback('?code=code-1&state=state-1', { strict: true })

    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(posts(fetchMock)).toHaveLength(1)
  })

  it('clears the stored attempt once it is used', async () => {
    answer(() => json(200, profile('owner')))
    openCallback('?code=code-1&state=state-1')

    await waitFor(() => expect(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)).toBeNull())
  })

  it('sends the kitchen to the dashboard once the session is open', async () => {
    answer(() => json(200, profile('kitchen')))
    const router = openCallback('?code=code-1&state=state-1')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('sends the owner to the dashboard once the session is open', async () => {
    answer(() => json(200, profile('owner')))
    const router = openCallback('?code=code-1&state=state-1')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('refuses a state that does not match the stored one, without calling the API', async () => {
    const fetchMock = answer(() => json(200, profile('owner')))
    openCallback('?code=code-1&state=state-2')

    const heading = await screen.findByRole('heading', { name: FAILED })
    expect(posts(fetchMock)).toHaveLength(0)
    expect(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)).toBeNull()
    expect(document.activeElement).toBe(heading)
    expect(screen.getByRole('alert').textContent).toContain('No hemos podido entrar')
  })

  it('shows the failure copy, and no code, when the provider reports another error', async () => {
    const fetchMock = answer(() => json(200, profile('owner')))
    openCallback('?error=server_error&error_description=code-1')

    expect(await screen.findByRole('heading', { name: FAILED })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: CANCELLED })).toBeNull()
    expect(posts(fetchMock)).toHaveLength(0)
    expect(document.body.textContent).not.toContain('code-1')
  })

  it('shows the cancelled screen for access_denied, focused, with its two actions', async () => {
    const fetchMock = answer(() => json(200, profile('owner')))
    openCallback('?error=access_denied&error_description=code-1')

    const heading = await screen.findByRole('heading', { name: CANCELLED })
    expect(document.activeElement).toBe(heading)
    expect(screen.getByText('Has cerrado la ventana de Google antes de terminar.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver a intentarlo' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver otras opciones' })).toBeTruthy()
    expect(posts(fetchMock)).toHaveLength(0)
    expect(document.body.textContent).not.toContain('code-1')
  })

  it('opens the other sign-in options from the cancelled screen', async () => {
    answer(() => json(200, profile('owner')))
    const router = openCallback('?error=access_denied')

    fireEvent.click(await screen.findByRole('button', { name: 'Ver otras opciones' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('starts a new Google sign-in from the cancelled screen', async () => {
    stubLeaving()
    openCallback('?error=access_denied')
    const assign = vi.fn()
    leaveWith(assign)

    fireEvent.click(await screen.findByRole('button', { name: 'Volver a intentarlo' }))

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(String(assign.mock.calls[0][0])).toMatch(new RegExp(`^${AUTHORIZE}\\?`))
  })

  it('shows the wrong-account screen, focused, with its alert and both actions', async () => {
    answer(() => json(403, { error: { code: 'no_panel_access', message: 'server text' } }))
    openCallback('?code=code-1&state=state-1')

    const heading = await screen.findByRole('heading', { name: NO_ACCESS })
    expect(document.activeElement).toBe(heading)
    expect(screen.getByRole('alert').textContent).toContain('No hemos podido entrar')
    expect(screen.getByRole('button', { name: 'Probar con otra cuenta de Google' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Entrar con correo' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('server text')
  })

  it('opens the email form from the wrong-account screen', async () => {
    answer(() => json(403, { error: { code: 'no_panel_access', message: 'server text' } }))
    const router = openCallback('?code=code-1&state=state-1')

    fireEvent.click(await screen.findByRole('button', { name: 'Entrar con correo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ start: 'email' })
  })

  it('starts a new Google sign-in from the wrong-account screen', async () => {
    answer(() => json(403, { error: { code: 'no_panel_access', message: 'server text' } }))
    openCallback('?code=code-1&state=state-1')
    await screen.findByRole('heading', { name: NO_ACCESS })
    stubLeaving()
    const assign = vi.fn()
    leaveWith(assign)

    fireEvent.click(screen.getByRole('button', { name: 'Probar con otra cuenta de Google' }))

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(String(assign.mock.calls[0][0])).toMatch(new RegExp(`^${AUTHORIZE}\\?`))
  })

  it('shows the failure copy for a 401 and retries from the login', async () => {
    answer(() => json(401, { error: { code: 'oidc_invalid', message: 'server text' } }))
    const router = openCallback('?code=code-1&state=state-1')

    expect(await screen.findByRole('heading', { name: FAILED })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Inténtalo de nuevo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it.each([
    ['a 502', () => json(502, { error: { code: 'oidc_unavailable', message: 'x' } }), UNAVAILABLE],
    ['a 404', () => json(404, { error: { code: 'not_found', message: 'x' } }), UNAVAILABLE],
    [
      'a network failure',
      () => {
        throw new TypeError('fetch failed')
      },
      UNAVAILABLE,
    ],
    ['a 429', () => json(429, { error: { code: 'rate_limited', message: 'x' } }), RATE_LIMIT],
  ])('shows the fixed copy for %s and never the server text', async (_label, response, copy) => {
    answer(response)
    openCallback('?code=code-1&state=state-1')

    expect(await screen.findByRole('heading', { name: copy })).toBeTruthy()
    expect(document.body.textContent).not.toContain('fetch failed')
    expect(document.body.textContent).not.toContain('"message"')
  })
})
