import { vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { InviteRoute } from '../features/auth/InviteRoute'
import { magicLinkLoader } from '../features/auth/magic-route'
import { DASHBOARD_ROUTE, INVITE_ROUTE, LOGIN_ROUTE } from '../features/auth/routes'

// Shared by the invitation route's tests: the link, the answers the API gives and the
// steps a visitor takes. Nothing here is shipped.

export const TOKEN = 'a'.repeat(43)

export const LOGIN_BODY = {
  user: { id: 'user-1', email: 'iria@praza.es', displayName: 'Iria Pereira' },
  staff: { id: 'staff-1', venueId: 'venue-1', role: 'floor' },
  staff_id: 'staff-1',
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Iria Pereira',
  role: 'floor',
  permissions: [],
  expires_at: '2026-11-28T20:00:00.000Z',
}

// The details the API gives for an open invitation: sent 21 nov, expires 23 nov at 21:00 Madrid.
export const DETAILS_BODY = {
  state: 'open',
  display_name: 'Iria Pereira',
  email: 'iria@praza.es',
  role_name: 'Sala y barra',
  invited_by_name: 'Marta R.',
  sent_at: '2026-11-21T20:00:00.000Z',
  expires_at: '2026-11-23T20:00:00.000Z',
}

export const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// Opens the invitation link: the token in the fragment, then the route inside a router.
export function openInvite(hash = `#token=${TOKEN}`) {
  window.history.replaceState(null, '', `${INVITE_ROUTE}${hash}`)
  const router = createMemoryRouter(
    [
      { path: INVITE_ROUTE, element: <InviteRoute />, loader: magicLinkLoader },
      { path: DASHBOARD_ROUTE, element: <p>Dashboard page</p> },
      { path: LOGIN_ROUTE, element: <p>Login page</p> },
    ],
    { initialEntries: [INVITE_ROUTE] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const isDetailsCall = (input: RequestInfo | URL) => String(input).endsWith('/invite/details')

// Stubs fetch. The details call gets the details answer (open by default); every other call
// gets the answer given. A function answer makes a new response per call.
export function answer(
  response: Response | (() => Promise<Response>),
  details: () => Response | Promise<Response> = () => json(200, DETAILS_BODY),
) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    if (isDetailsCall(input)) return details()
    return typeof response === 'function' ? response() : response.clone()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export const acceptCalls = (fetchMock: ReturnType<typeof answer>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/invite/accept'))

export const detailsCalls = (fetchMock: ReturnType<typeof answer>) =>
  fetchMock.mock.calls.filter(([url]) => isDetailsCall(url))

// Waits for the name step and presses Continuar on it, as a visitor does with the name kept.
export async function continueFromName() {
  await screen.findByRole('heading', { name: 'Bienvenida al equipo' })
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
}

// Goes through the name step, then types the password and presses Continuar.
export async function enterPassword(password: string) {
  await continueFromName()
  const input = await screen.findByLabelText('Contraseña nueva')
  fireEvent.change(input, { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
}

// Presses the four digits on the keypad.
export function enterPin(digits = ['1', '3', '5', '7']) {
  for (const digit of digits) {
    fireEvent.click(screen.getByRole('button', { name: digit }))
  }
}

// Goes through all three steps with the default password and PIN.
export async function completeSteps(password: string) {
  await enterPassword(password)
  enterPin()
}
