// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { LoginRoute } from './LoginRoute'
import { LOGIN_ROUTE } from './routes'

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
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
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
