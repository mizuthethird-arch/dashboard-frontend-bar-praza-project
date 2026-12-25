// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { MagicLinkRoute } from './MagicLinkRoute'
import { magicLinkLoader } from './magic-route'
import { acknowledgeLogin, listenForLogin } from './auth-sync'
import { CONSOLE_ROUTE, DASHBOARD_ROUTE, LOGIN_ROUTE, MAGIC_LINK_ROUTE } from './routes'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
  staff_id: 's1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Ana Ruiz',
  role,
})

const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

// Sets the page's address the way a link opens it, then renders the route inside a router.
function openLink(hash: string, { strict = false }: { strict?: boolean } = {}) {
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
  const tree = <RouterProvider router={router} />
  render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  return router
}

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Answers the verify call and the /me call differently, as the API does.
function answerByPath(verify: () => Promise<Response>, me: number) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/magic-link/verify')) return verify()
    if (path.endsWith('/auth/me')) return me === 200 ? json(200, profile('kitchen')) : json(me)
    return json(404)
  })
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

  it('checks the token exactly once, under StrictMode, which runs effects twice', async () => {
    const fetchMock = answer(json(200, profile('kitchen')))
    openLink('#token=abc123', { strict: true })

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 600))
    const verifies = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/verify'))
    expect(verifies).toHaveLength(1)
  })

  it('sends the kitchen to the dashboard once no other tab answers', async () => {
    answer(json(200, profile('kitchen')))
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('sends the owner to the dashboard once no other tab answers', async () => {
    answer(json(200, profile('owner')))
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('sends any other role to the dashboard, because the API already checked panel access', async () => {
    answer(json(200, profile('bartender')))
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('tells the visitor the session is open when another tab takes it, and does not navigate', async () => {
    // The login tab that is waiting hears the sign-in and answers.
    const stop = listenForLogin(() => acknowledgeLogin())
    try {
      answer(json(200, profile('kitchen')))
      const router = openLink('#token=abc123')

      expect(
        await screen.findByText(
          'Sesión iniciada. Ya puedes cerrar esta pestaña.',
          {},
          { timeout: 3000 },
        ),
      ).toBeTruthy()
      expect(router.state.location.pathname).toBe(MAGIC_LINK_ROUTE)
    } finally {
      stop()
    }
  })

  it('does not show the session as open on an acknowledgement alone when /me says the visitor is signed out', async () => {
    const stop = listenForLogin(() => acknowledgeLogin())
    try {
      answerByPath(async () => json(200, profile('kitchen')), 401)
      const router = openLink('#token=abc123')

      await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
        timeout: 3000,
      })
      expect(screen.queryByText('Sesión iniciada. Ya puedes cerrar esta pestaña.')).toBeNull()
    } finally {
      stop()
    }
  })

  it('does not show the session as open when the acknowledgement comes but /me cannot be read', async () => {
    const stop = listenForLogin(() => acknowledgeLogin())
    try {
      answerByPath(async () => json(200, profile('kitchen')), 500)
      const router = openLink('#token=abc123')

      await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
        timeout: 3000,
      })
      expect(screen.queryByText('Sesión iniciada. Ya puedes cerrar esta pestaña.')).toBeNull()
    } finally {
      stop()
    }
  })

  it('shows an expired or used link, with a button for a new one', async () => {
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

  it('keeps the button of a failed link as narrow as the sign-in form', async () => {
    answer(json(400))
    openLink('#token=abc123')

    const button = await screen.findByRole('button', { name: 'Volver al inicio de sesión' })
    expect(button.parentElement?.classList.contains('max-w-[var(--form-max-width)]')).toBe(true)
  })

  it('shows the no-access state for a 403', async () => {
    answer(json(403))
    openLink('#token=abc123')

    expect(await screen.findByText('Esta cuenta no tiene acceso al panel')).toBeTruthy()
  })

  it('never shows the connection message for an HTTP error', async () => {
    answer(json(500))
    openLink('#token=abc123')

    expect(
      await screen.findByText(
        'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(UNAVAILABLE)).toBeNull()
  })

  it('shows the connection message only when the request never reached the API', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    openLink('#token=abc123')

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy()
  })

  it('counts a failed request as signed in when /me says the visitor is', async () => {
    answerByPath(() => Promise.reject(new TypeError('Failed to fetch')), 200)
    const router = openLink('#token=abc123')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE), {
      timeout: 3000,
    })
  })

  it('shows the connection message when the request failed and /me says no', async () => {
    answerByPath(() => Promise.reject(new TypeError('Failed to fetch')), 401)
    openLink('#token=abc123')

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy()
  })

  it('shows the iOS message in the browser, where the installed app has no session', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)',
    })
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    answer(json(200, profile('kitchen')))
    const router = openLink('#token=abc123')

    expect(
      await screen.findByText(
        'Sesión iniciada en el navegador. Si usas la app instalada, introduce el código del email.',
        {},
        { timeout: 3000 },
      ),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe(MAGIC_LINK_ROUTE)
  })

  it('shows an invalid link when the address has no token, and asks nothing of the API', async () => {
    const fetchMock = answer(json(200, profile('owner')))
    openLink('')

    expect(await screen.findByText('Enlace no válido.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows an invalid link when the token fragment is not valid percent-encoding, and asks nothing of the API', async () => {
    const fetchMock = answer(json(200, profile('owner')))
    openLink('#token=%E0%A4%A')

    expect(await screen.findByText('Enlace no válido.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
