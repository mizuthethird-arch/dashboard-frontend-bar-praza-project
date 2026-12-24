import { render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, vi } from 'vitest'
import { routes } from '../app/router'
import { ok, refused, stubPanelApi } from './panel-api'

export const SECOND_FACTOR = '/api/v1/staff/auth/second-factor'
export const STATE = `GET ${SECOND_FACTOR}`
export const VERIFY = `POST ${SECOND_FACTOR}`
export const ME = 'GET /api/v1/staff/auth/me'
export const SESSION = {
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role: 'owner' },
  staff_id: 's1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Ana Ruiz',
  role: 'owner',
}
export const SETUP = { step: 'setup', methods: ['totp', 'passkey'] }
export const NEEDS_FACTOR = refused(403, 'second_factor_required', SETUP)
export const SIGNED_OUT = {
  [ME]: refused(401, 'session_expired'),
  'GET /api/v1/staff/auth/device': refused(404, 'not_found'),
}

type Routes = Parameters<typeof stubPanelApi>[0]

/** Opens the whole panel at an address, signed out, with these answers of the API. */
export function openPanel(path: string, answers: Routes) {
  const api = stubPanelApi({ ...SIGNED_OUT, ...answers })
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  const user = userEvent.setup()
  const arrivesAt = (route: string) =>
    waitFor(() => expect(router.state.location.pathname).toBe(route), { timeout: 8000 })
  /** From now on the cookies of the person open a session. */
  const signIn = () => {
    api.routes[ME] = ok(SESSION)
  }
  return { ...api, router, user, arrivesAt, signIn }
}

/** A device that answers with one passkey. */
export function stubDevice() {
  const device = {
    create: vi.fn().mockResolvedValue({ toJSON: () => ({ id: 'new-key' }) }),
    get: vi.fn().mockResolvedValue({ toJSON: () => ({ id: 'known-key' }) }),
  }
  vi.stubGlobal(
    'PublicKeyCredential',
    class {
      static parseRequestOptionsFromJSON = (options: object) => options
      static parseCreationOptionsFromJSON = (options: object) => options
    },
  )
  Object.defineProperty(navigator, 'credentials', { value: device, configurable: true })
  return device
}

export function resetBrowser() {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'credentials')
  sessionStorage.clear()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
}
