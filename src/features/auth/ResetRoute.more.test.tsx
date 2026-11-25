// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ResetRoute } from './ResetRoute'
import { magicLinkLoader } from './magic-route'
import { LOGIN_ROUTE, RESET_ROUTE } from './routes'
import { TOAST_EXIT_MS, TOAST_MS } from './sign-in-timing'

const json = (status: number) => new Response(null, { status })
const NEW = 'una-clave-nueva-1'

function openReset() {
  window.history.replaceState(null, '', '/auth/reset#token=abc123')
  const router = createMemoryRouter(
    [
      { path: RESET_ROUTE, element: <ResetRoute />, loader: magicLinkLoader },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [RESET_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const fill = (password: string) => {
  fireEvent.change(document.querySelector('input[name="password"]') as HTMLInputElement, {
    target: { value: password },
  })
  fireEvent.change(document.querySelector('input[name="repeat"]') as HTMLInputElement, {
    target: { value: password },
  })
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('the reset route, its other paths', () => {
  it('Volver on the form goes back to the sign-in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(204)),
    )
    const router = openReset()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Volver' })).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('the success button goes to the sign-in without waiting for the timer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(204)),
    )
    const router = openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )
    fill(NEW)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    await screen.findByRole('heading', { name: 'Contraseña cambiada' })

    fireEvent.click(screen.getByRole('button', { name: 'Ir al inicio de sesión' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ passwordReset: true })
  })

  it('a rate limit shows its toast, which leaves by itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json(429)),
    )
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )
    fill(NEW)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
    expect(await screen.findByText('Demasiados intentos. Espera unos minutos.')).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + TOAST_EXIT_MS + 50)
    })

    expect(screen.queryByText('Demasiados intentos. Espera unos minutos.')).toBeNull()
  })
})
