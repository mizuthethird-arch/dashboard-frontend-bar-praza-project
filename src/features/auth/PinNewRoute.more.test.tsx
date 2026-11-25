// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PinNewRoute } from './PinNewRoute'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'
import { TOAST_EXIT_MS, TOAST_MS } from './sign-in-timing'

const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'
const GENERIC = 'El PIN no es válido.'

function openPinNew() {
  const router = createMemoryRouter(
    [
      { path: PIN_NEW_ROUTE, element: <PinNewRoute /> },
      { path: DASHBOARD_ROUTE, element: <p>Dashboard page</p> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [PIN_NEW_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const typeDigits = (digits: string) => {
  for (const digit of digits) fireEvent.click(screen.getByRole('button', { name: digit }))
}

const setPin = (pin: string) => {
  typeDigits(pin)
  typeDigits(pin)
}

const pending = () => new Promise<Response>(() => {})

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the set-PIN screen, its other paths', () => {
  it('a lost connection says it could not connect', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    openPinNew()

    setPin('4821')

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy()
  })

  it('a reason code the page does not know shows the generic sentence', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { reasons: ['server-text'] } }), { status: 422 }),
      ),
    )
    openPinNew()

    setPin('4821')

    expect(await screen.findByText(GENERIC)).toBeTruthy()
  })

  it('pressing keys while the PIN is on its way sends nothing more', async () => {
    const fetchMock = vi.fn(async () => pending())
    vi.stubGlobal('fetch', fetchMock)
    openPinNew()

    setPin('4821')
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    typeDigits('4821')
    fireEvent.keyDown(document, { key: '4' })

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a digit typed after the repeat is complete does not start a second request', async () => {
    const fetchMock = vi.fn(async () => pending())
    vi.stubGlobal('fetch', fetchMock)
    openPinNew()

    setPin('4821')
    fireEvent.keyDown(document, { key: '9' })

    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a PIN saved with no session left goes to the dashboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/staff/me/pin')
          ? new Response(null, { status: 204 })
          : new Response(null, { status: 401 }),
      ),
    )
    const router = openPinNew()

    setPin('4821')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('the saved toast leaves by itself after its time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/staff/me/pin') ? new Response(null, { status: 204 }) : pending(),
      ),
    )
    openPinNew()

    setPin('4821')
    expect(await screen.findByText('PIN actualizado')).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + TOAST_EXIT_MS + 50)
    })
    expect(screen.queryByText('PIN actualizado')).toBeNull()
  })

  it('unmounting while the toast waits for its timer leaves no pending update', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 429 })),
    )
    openPinNew()

    setPin('4821')
    await screen.findByText('Demasiados intentos. Espera unos minutos.')
    cleanup()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + TOAST_EXIT_MS + 50)
    })
  })

  it('Volver during entry sends nothing', async () => {
    const fetchMock = vi.fn(async () => pending())
    vi.stubGlobal('fetch', fetchMock)
    const router = openPinNew()

    typeDigits('4821')
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hostile text typed as keys never reaches the boxes', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => pending()),
    )
    openPinNew()

    for (const text of ['<script>', "' OR 1=1", 'Enter']) {
      fireEvent.keyDown(document, { key: text })
    }

    expect(screen.getByRole('group', { name: 'PIN' }).textContent).toBe('')
  })
})
