// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { SwitchRoute } from './SwitchRoute'
import { CONSOLE_ROUTE, DASHBOARD_ROUTE, LOGIN_ROUTE, SWITCH_ROUTE } from './routes'

const announce = vi.hoisted(() => vi.fn())
vi.mock('./auth-sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./auth-sync')>()),
  announceAuthEvent: announce,
}))

const IRIA = '0c7a2f4e-8d3b-4e7a-9f1c-2b5d6e8f0a13'
const UXIA = '5e1d0a6b-3c2f-4b8e-8a7d-9f0e1c2b3a48'
const PATHS = {
  people: '/api/v1/staff/auth/people',
  me: '/api/v1/staff/auth/me',
  switch: '/api/v1/staff/auth/switch',
  logout: '/api/v1/staff/auth/logout',
} as const

type Endpoint = keyof typeof PATHS
type Answers = Partial<Record<Endpoint, () => Response>>

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const session = (role: string) => ({
  user: { id: 'u-iria', email: 'iria@praza.es', displayName: 'Iria' },
  staff: { id: 's-iria', venueId: 'v1', role },
  staff_id: 's-iria',
  role_name: 'Encargado',
  permissions: [],
  has_pin: true,
  display_name: 'Iria',
  role,
})

const PEOPLE_BODY = {
  people: [
    { id: IRIA, display_name: 'Iria', role_name: 'Sala y barra', is_self: true },
    { id: UXIA, display_name: 'Uxía', role_name: 'Cocina', is_self: false },
  ],
}

const DEFAULTS: Record<Endpoint, () => Response> = {
  people: () => json(200, PEOPLE_BODY),
  me: () => json(200, session('floor')),
  switch: () => json(200, {}),
  logout: () => new Response(null, { status: 204 }),
}

function stubApi(answers: Answers = {}) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const endpoint = (Object.keys(PATHS) as Endpoint[]).find(
      (name) => PATHS[name] === String(input),
    )
    if (!endpoint) return json(404)
    return (answers[endpoint] ?? DEFAULTS[endpoint])()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function openSwitch() {
  const router = createMemoryRouter(
    [
      { path: SWITCH_ROUTE, element: <SwitchRoute /> },
      { path: DASHBOARD_ROUTE, element: <p>Dashboard page</p> },
      { path: CONSOLE_ROUTE, element: <p>Console page</p> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [SWITCH_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const typePin = (pin: string) => {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

async function pickUxia() {
  fireEvent.click(await screen.findByRole('button', { name: 'Uxía Cocina' }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  announce.mockClear()
})

describe('the switch route', () => {
  it('lists the people and names the signed-in person in the note', async () => {
    stubApi()
    openSwitch()

    expect(await screen.findByRole('button', { name: 'Uxía Cocina' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Iria Sala y barra' })).toBeTruthy()
    expect(screen.getByText(/guardado a nombre de Iria\./)).toBeTruthy()
  })

  it('opens the PIN screen of the person picked', async () => {
    stubApi()
    openSwitch()
    await pickUxia()

    expect(screen.getByRole('heading', { name: 'Hola, Uxía' })).toBeTruthy()
  })

  it.each([
    ['owner', DASHBOARD_ROUTE, 'Dashboard page'],
    ['kitchen', DASHBOARD_ROUTE, 'Dashboard page'],
  ])('goes to the home of a %s after the switch works', async (role, path, page) => {
    stubApi({ me: () => json(200, session(role)) })
    const router = openSwitch()
    await pickUxia()
    typePin('2468')

    await waitFor(() => expect(router.state.location.pathname).toBe(path))
    expect(screen.getByText(page)).toBeTruthy()
    expect(announce).toHaveBeenCalledWith('login')
  })

  it('sends the switch with the PIN and the person picked', async () => {
    const fetchMock = stubApi({ me: () => json(200, session('kitchen')) })
    openSwitch()
    await pickUxia()
    typePin('2468')

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url) === PATHS.switch)).toBe(true),
    )
    const switchCall = fetchMock.mock.calls.find(([url]) => String(url) === PATHS.switch)
    expect(JSON.parse(String(switchCall?.[1]?.body))).toEqual({ staff_id: UXIA, pin: '2468' })
  })

  it('keeps the PIN screen with the attempts left after a wrong PIN', async () => {
    stubApi({
      switch: () =>
        json(401, { error: { code: 'wrong_pin', message: 'Wrong PIN', attempts_left: 2 } }),
    })
    const router = openSwitch()
    await pickUxia()
    typePin('1111')

    expect(await screen.findByText('PIN incorrecto. Te quedan 2 intentos.')).toBeTruthy()
    expect(router.state.location.pathname).toBe(SWITCH_ROUTE)
  })

  it('sends the visitor to sign in again when the session ends during the switch', async () => {
    stubApi({
      switch: () => json(401, { error: { code: 'session_expired', message: 'Expired' } }),
    })
    const router = openSwitch()
    await pickUxia()
    typePin('2468')

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(announce).not.toHaveBeenCalled()
  })

  it('goes back to the list from the PIN screen', async () => {
    stubApi()
    openSwitch()
    await pickUxia()
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))

    expect(await screen.findByRole('button', { name: 'Uxía Cocina' })).toBeTruthy()
  })

  it('ends the session and opens the email sign-in for another person', async () => {
    const fetchMock = stubApi()
    const router = openSwitch()
    fireEvent.click(await screen.findByRole('button', { name: 'Otra persona Entrar con correo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ start: 'email' })
    expect(fetchMock.mock.calls.some(([url]) => String(url) === PATHS.logout)).toBe(true)
    expect(announce).toHaveBeenCalledWith('logout')
  })

  it('stays on the list with a message when the session cannot be ended', async () => {
    stubApi({ logout: () => json(500) })
    const router = openSwitch()
    fireEvent.click(await screen.findByRole('button', { name: 'Otra persona Entrar con correo' }))

    expect(
      await screen.findByText('No pudimos cambiar de persona. Inténtalo de nuevo.'),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe(SWITCH_ROUTE)
    expect(announce).not.toHaveBeenCalled()
  })

  it('opens the email sign-in from a lock too', async () => {
    stubApi({
      switch: () => json(423, { error: { code: 'locked', message: 'locked' } }),
    })
    const router = openSwitch()
    await pickUxia()
    typePin('1111')
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar con correo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('sends the visitor to sign in when the people list says the session has ended', async () => {
    stubApi({ people: () => json(401, { error: { code: 'session_expired' } }) })
    const router = openSwitch()

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('sends the visitor to sign in when the session check says it has ended', async () => {
    stubApi({ me: () => json(401) })
    const router = openSwitch()

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
  })

  it('opens the dashboard when the session cannot be read after the switch', async () => {
    let checks = 0
    stubApi({
      me: () => (++checks === 1 ? json(200, session('kitchen')) : json(401)),
    })
    const router = openSwitch()
    await pickUxia()
    typePin('2468')

    await waitFor(() => expect(router.state.location.pathname).toBe(DASHBOARD_ROUTE))
  })

  it('shows a message and the other-person choice when the list cannot be loaded', async () => {
    stubApi({ people: () => json(500) })
    openSwitch()

    expect(
      await screen.findByText('No pudimos cargar las personas. Inténtalo de nuevo.'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Otra persona Entrar con correo' })).toBeTruthy()
  })
})
