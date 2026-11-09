// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { PinNewRoute } from './PinNewRoute'
import { DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const INTRO = 'Tu enlace es válido. Introduce un PIN de 4 dígitos para entrar en este dispositivo.'
const REPEAT = 'Repite tu PIN para confirmarlo.'
const MISMATCH = 'Los PIN no coinciden. Empieza de nuevo.'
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

const key = (digit: string) => fireEvent.click(screen.getByRole('button', { name: digit }))
const typeDigits = (digits: string) => {
  for (const digit of digits) key(digit)
}
const boxes = () => screen.getByRole('group', { name: 'PIN' }).children
const filledBoxes = () => Array.from(boxes()).filter((box) => box.children.length > 0).length

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the set-PIN screen', () => {
  it('draws the heading, the intro, four empty boxes and the keys 0 to 9 with Borrar', () => {
    answer(() => json(204))
    openPinNew()

    expect(screen.getByRole('heading', { level: 1, name: 'Crea tu PIN' })).toBeTruthy()
    expect(screen.getByText(INTRO)).toBeTruthy()
    expect(boxes()).toHaveLength(4)
    expect(filledBoxes()).toBe(0)
    for (const digit of '0123456789')
      expect(screen.getByRole('button', { name: digit })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Borrar' })).toBeTruthy()
  })

  it('after four digits it asks for the same PIN again, and sends nothing yet', async () => {
    const fetchMock = answer(() => json(204))
    openPinNew()

    typeDigits('4821')

    expect(await screen.findByText(REPEAT)).toBeTruthy()
    expect(filledBoxes()).toBe(0)
    expect(pinCalls(fetchMock)).toHaveLength(0)
  })

  it('the same PIN twice is saved once, with its body only, and goes to the home of the role', async () => {
    const fetchMock = answer(() => new Response(null, { status: 204 }))
    const router = openPinNew()

    typeDigits('4821')
    typeDigits('4821')

    expect(await screen.findByText('PIN actualizado')).toBeTruthy()
    const [, init] = pinCalls(fetchMock)[0] as unknown as [string, RequestInit]
    expect(init.method).toBe('PUT')
    expect(JSON.parse(String(init.body))).toEqual({ new_pin: '4821' })
    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('a repeat that differs says so, starts again, and sends nothing', async () => {
    const fetchMock = answer(() => json(204))
    openPinNew()

    typeDigits('4821')
    typeDigits('4822')

    expect(await screen.findByText(MISMATCH)).toBeTruthy()
    expect(screen.getByText(INTRO)).toBeTruthy()
    expect(pinCalls(fetchMock)).toHaveLength(0)
  })

  it('Borrar takes off the last digit of the first PIN', () => {
    answer(() => json(204))
    openPinNew()

    typeDigits('48')
    fireEvent.click(screen.getByRole('button', { name: 'Borrar' }))

    expect(filledBoxes()).toBe(1)
  })

  it('a weak PIN shows its reason, starts again, and clears the boxes', async () => {
    answer(() => json(422, { error: { code: 'weak_pin', reasons: ['sequential'] } }))
    openPinNew()

    typeDigits('1234')
    typeDigits('1234')

    expect(await screen.findByText('Evita los números seguidos.')).toBeTruthy()
    expect(screen.getByText(INTRO)).toBeTruthy()
    expect(filledBoxes()).toBe(0)
  })

  it('a PIN session that cannot set a PIN goes to the email sign-in', async () => {
    answer(() => json(403))
    const router = openPinNew()

    typeDigits('4821')
    typeDigits('4821')

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ start: 'email' })
  })

  it('a rate limit shows its toast and keeps the page', async () => {
    answer(() => json(429))
    openPinNew()

    typeDigits('4821')
    typeDigits('4821')

    expect(await screen.findByText(RATE)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Crea tu PIN' })).toBeTruthy()
  })

  it('a server error shows only the server toast', async () => {
    answer(() => json(500))
    openPinNew()

    typeDigits('4821')
    typeDigits('4821')

    expect(await screen.findByText(SERVER)).toBeTruthy()
  })

  it('Volver leaves for the sign-in', () => {
    answer(() => json(204))
    const router = openPinNew()

    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))

    expect(router.state.location.pathname).toBe(LOGIN_ROUTE)
  })

  it('the digits also come from the keyboard, and other keys do nothing', () => {
    answer(() => json(204))
    openPinNew()

    for (const digit of '48') fireEvent.keyDown(document, { key: digit })
    fireEvent.keyDown(document, { key: 'a' })
    fireEvent.keyDown(document, { key: '<' })

    expect(filledBoxes()).toBe(2)
  })

  it('Backspace on the keyboard takes off the last digit', () => {
    answer(() => json(204))
    openPinNew()

    typeDigits('48')
    fireEvent.keyDown(document, { key: 'Backspace' })

    expect(filledBoxes()).toBe(1)
  })

  it('a held key or a shortcut with a modifier types nothing', () => {
    answer(() => json(204))
    openPinNew()

    fireEvent.keyDown(document, { key: '4', repeat: true })
    fireEvent.keyDown(document, { key: '4', ctrlKey: true })
    fireEvent.keyDown(document, { key: '4', metaKey: true })
    fireEvent.keyDown(document, { key: '4', altKey: true })

    expect(filledBoxes()).toBe(0)
  })

  it('never keeps the PIN in browser storage', async () => {
    answer(() => new Response(null, { status: 204 }))
    openPinNew()

    typeDigits('4821')
    typeDigits('4821')
    await screen.findByText('PIN actualizado')

    expect(localStorage.length + sessionStorage.length).toBe(0)
  })
})
