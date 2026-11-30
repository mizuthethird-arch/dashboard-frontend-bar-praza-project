// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../../app/router'
import { GOOGLE_ATTEMPT_KEY } from './google-sign-in'
import { GOOGLE_CALLBACK_ROUTE, LOGIN_ROUTE } from './routes'

const AUTHORIZE = 'https://idp.example.test/oauth2/authorize'

// The visitor is signed out and no device is remembered, so the page opens on its options.
function stubSignedOut() {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input) => {
      const path = String(input)
      if (path.endsWith('/auth/me')) return new Response(null, { status: 401 })
      if (path.endsWith('/auth/device')) return new Response(null, { status: 404 })
      return new Response(null, { status: 404 })
    }),
  )
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('LoginRoute with Google sign-in', () => {
  it('shows the Google button when both variables are set over https', async () => {
    vi.stubEnv('VITE_GOOGLE_AUTHORIZE_URL', AUTHORIZE)
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1')
    stubSignedOut()
    renderAt(LOGIN_ROUTE)

    expect(await screen.findByRole('button', { name: 'Continuar con Google' })).toBeTruthy()
  })

  it('shows the Google button inactive when the authorize URL is not https or loopback', async () => {
    vi.stubEnv('VITE_GOOGLE_AUTHORIZE_URL', 'http://idp.example.test/authorize')
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1')
    stubSignedOut()
    renderAt(LOGIN_ROUTE)

    await screen.findByRole('button', { name: 'Continuar con correo' })
    const button = screen.getByRole('button', { name: 'Continuar con Google' })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })

  it('stores the attempt and leaves for the authorization endpoint when the button is pressed', async () => {
    vi.stubEnv('VITE_GOOGLE_AUTHORIZE_URL', AUTHORIZE)
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-1')
    stubSignedOut()
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, origin: 'https://panel.example.test', assign })
    renderAt(LOGIN_ROUTE)

    fireEvent.click(await screen.findByRole('button', { name: 'Continuar con Google' }))

    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1))
    expect(String(assign.mock.calls[0][0])).toMatch(new RegExp(`^${AUTHORIZE}\\?`))
    expect(sessionStorage.getItem(GOOGLE_ATTEMPT_KEY)).not.toBeNull()
  })

  it('serves the callback without a session, so the protected guard does not send it to the login', async () => {
    stubSignedOut()
    window.history.replaceState(null, '', `${GOOGLE_CALLBACK_ROUTE}?code=code-1&state=state-1`)
    renderAt(GOOGLE_CALLBACK_ROUTE)

    expect(await screen.findByRole('status')).toBeTruthy()
    expect(window.location.pathname).toBe(GOOGLE_CALLBACK_ROUTE)
  })
})
