// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PinNewRoute } from './PinNewRoute'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const SETPIN_MISMATCH = 'Los PIN no coinciden.'
const SETPIN_LENGTH = 'El PIN debe tener 4 dígitos.'
const SERVER = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'
const RATE = 'Demasiados intentos. Espera unos minutos.'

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

// The session check the page makes for its role's home: a profile for the owner.
function answer(pin: () => Response | Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/staff/me/pin')) return pin()
    if (path.endsWith('/auth/me')) {
      return json(200, {
        user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
        staff: { id: 's1', venueId: 'v1', role: 'owner' },
      })
    }
    return json(404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const pinCalls = (fetchMock: ReturnType<typeof answer>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/staff/me/pin'))

const newField = () => screen.getByLabelText('Nuevo PIN') as HTMLInputElement
const repeatField = () => screen.getByLabelText('Repite el PIN') as HTMLInputElement

// Fills the two fields and presses the button, as a visitor does.
function submitPins(pin: string, repeat = pin) {
  fireEvent.change(newField(), { target: { value: pin } })
  fireEvent.change(repeatField(), { target: { value: repeat } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar PIN' }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the set-PIN screen', () => {
  it('draws two numeric PIN fields that take no more than four digits', () => {
    answer(() => json(204))
    openPinNew()

    expect(newField().inputMode).toBe('numeric')
    expect(repeatField().inputMode).toBe('numeric')
    expect(newField().maxLength).toBe(4)
    expect(repeatField().maxLength).toBe(4)
  })

  it('refuses two PINs that do not match, and sends nothing', async () => {
    const fetchMock = answer(() => json(204))
    openPinNew()

    submitPins('4821', '4822')

    expect(await screen.findByText(SETPIN_MISMATCH)).toBeTruthy()
    expect(pinCalls(fetchMock)).toHaveLength(0)
  })

  it('refuses a PIN that is not four digits, and sends nothing', async () => {
    const fetchMock = answer(() => json(204))
    openPinNew()

    submitPins('48a')

    expect(await screen.findByText(SETPIN_LENGTH)).toBeTruthy()
    expect(pinCalls(fetchMock)).toHaveLength(0)
  })

  it('a saved PIN says so in a toast and goes to the home of the role', async () => {
    const fetchMock = answer(() => new Response(null, { status: 204 }))
    const router = openPinNew()

    submitPins('4821')

    expect(await screen.findByText('PIN actualizado')).toBeTruthy()
    expect(pinCalls(fetchMock)).toHaveLength(1)
    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('a weak PIN shows its reason under the field and clears both fields', async () => {
    answer(() => json(422, { error: { code: 'weak_pin', reasons: ['sequential'] } }))
    openPinNew()

    submitPins('1234')

    expect(await screen.findByText('Evita los números seguidos.')).toBeTruthy()
    expect(newField().value).toBe('')
    expect(repeatField().value).toBe('')
  })

  it('a PIN session that cannot set a PIN goes to the email sign-in', async () => {
    answer(() => json(403))
    const router = openPinNew()

    submitPins('4821')

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ start: 'email' })
  })

  it('a rate limit shows its toast and keeps the form', async () => {
    answer(() => json(429))
    openPinNew()

    submitPins('4821')

    expect(await screen.findByText(RATE)).toBeTruthy()
    expect(newField()).toBeTruthy()
  })

  it('a server error shows only the server toast', async () => {
    answer(() => json(500))
    openPinNew()

    submitPins('4821')

    expect(await screen.findByText(SERVER)).toBeTruthy()
  })

  it('a double press sends one request', async () => {
    const fetchMock = answer(() => new Promise<Response>(() => {}))
    openPinNew()

    submitPins('4821')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar PIN' }))

    await waitFor(() => expect(pinCalls(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(pinCalls(fetchMock)).toHaveLength(1)
  })

  it('never keeps the PIN in browser storage', async () => {
    answer(() => new Response(null, { status: 204 }))
    openPinNew()

    submitPins('4821')
    await screen.findByText('PIN actualizado')

    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})
