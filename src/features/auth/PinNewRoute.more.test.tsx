// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PinNewRoute } from './PinNewRoute'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'
import { TOAST_EXIT_MS, TOAST_MS } from './sign-in-timing'

const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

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

const submitPins = (pin: string) => {
  fireEvent.change(screen.getByLabelText('Nuevo PIN'), { target: { value: pin } })
  fireEvent.change(screen.getByLabelText('Repite el PIN'), { target: { value: pin } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar PIN' }))
}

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

    submitPins('4821')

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

    submitPins('4821')

    expect(await screen.findByText('El PIN no es válido.')).toBeTruthy()
  })

  it('a form sent again while the first request is on its way sends nothing more', async () => {
    const fetchMock = vi.fn(async () => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', fetchMock)
    openPinNew()

    fireEvent.change(screen.getByLabelText('Nuevo PIN'), { target: { value: '4821' } })
    fireEvent.change(screen.getByLabelText('Repite el PIN'), { target: { value: '4821' } })
    const form = document.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a saved PIN with no session left goes to the home of an unknown role, the dashboard', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/staff/me/pin')
          ? new Response(null, { status: 204 })
          : new Response(null, { status: 401 }),
      ),
    )
    const router = openPinNew()

    submitPins('4821')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('the PIN saved toast leaves by itself after its time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Promise<Response>(() => {})),
    )
    openPinNew()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/staff/me/pin')
          ? new Response(null, { status: 204 })
          : new Promise<Response>(() => {}),
      ),
    )

    submitPins('4821')
    expect(await screen.findByText('PIN actualizado')).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(TOAST_MS + TOAST_EXIT_MS + 50)
    })
    expect(screen.queryByText('PIN actualizado')).toBeNull()
  })
})
