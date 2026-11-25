// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { heldMove, holdMove, releaseHeld } from './auth-sync'
import { LoginRoute } from './LoginRoute'
import { LOGIN_ROUTE } from './routes'

const SESSION = {
  user: { id: 'u-1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}

const DEVICE = {
  device: {
    name: 'Tablet barra · consola',
    initials: 'AR',
    displayName: 'Ana Ruiz',
    emailMasked: 'a***@praza.es',
    lockedUntil: null,
  },
}

// The login page as the router gives it, arriving with the given state.
function arrive(state?: object) {
  const router = createMemoryRouter(
    [
      {
        path: LOGIN_ROUTE,
        element: <LoginRoute />,
        loader: () => ({ device: { kind: 'remembered', ...DEVICE } }),
      },
    ],
    { initialEntries: [{ pathname: LOGIN_ROUTE, state }] },
  )
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the login page after a password reset', () => {
  it('skips the remembered device and opens the email form', async () => {
    arrive({ passwordReset: true })

    expect(await screen.findByLabelText('Correo electrónico')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Bienvenido de nuevo' })).toBeNull()
  })

  it('opens the forgot-password view when a reset link was refused as expired', async () => {
    arrive({ start: 'reset' })

    expect(await screen.findByRole('heading', { name: 'Restablecer contraseña' })).toBeTruthy()
  })

  it('explains a 403 from another tab with the no-access notice', async () => {
    arrive({ noAccess: true })

    expect(await screen.findByText('Esta cuenta no tiene acceso al panel')).toBeTruthy()
  })

  it('offers the PIN on an ordinary arrival with a remembered device', async () => {
    arrive(undefined)

    expect(await screen.findByRole('heading', { name: 'Bienvenido de nuevo' })).toBeTruthy()
  })
})

describe('the login page after its own sign-in', () => {
  it('drops a sign-in that was held behind the banner when the visitor signs in here', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(SESSION), { status: 200 })),
    )
    const resume = vi.fn()
    holdMove(resume)
    arrive({ start: 'email' })

    try {
      const user = userEvent.setup()
      await user.type(await screen.findByLabelText('Correo electrónico'), 'ana@praza.es')
      await user.type(screen.getByLabelText('Contraseña', { exact: true }), 'una-clave-larga-123')
      await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }))

      await waitFor(() => expect(heldMove()).toBeNull(), { timeout: 5000 })
      expect(resume).not.toHaveBeenCalled()
    } finally {
      releaseHeld()
    }
  }, 15000)
})
