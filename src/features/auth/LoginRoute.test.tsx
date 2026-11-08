// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../../app/router'
import { REVOKED_NOTICE } from './PinScreen'

const SIGN_IN_PATH = '/api/v1/staff/auth/login'

const DEVICE_BODY = {
  device: { name: 'Tablet barra · consola' },
  staff: { initials: 'MR', display_name: 'Marta Ruiz', email_masked: 'm***@praza.es' },
  locked_until: null,
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// Answers the calls the login route makes. Each answer is a function, so every call gets a
// fresh Response. The visitor is signed in once a PIN is accepted, as the API's cookies would.
function stubAuth(answers: {
  device?: () => Response
  pin?: () => Response
  forget?: () => Response
}) {
  let inside = false
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const path = String(input)
    const method = init?.method ?? 'GET'
    if (path.endsWith('/auth/me')) return new Response(null, { status: inside ? 200 : 401 })
    if (path.endsWith('/auth/refresh')) return new Response(null, { status: 401 })
    if (path.endsWith('/auth/device') && method === 'DELETE') {
      return answers.forget?.() ?? new Response(null, { status: 404 })
    }
    if (path.endsWith('/auth/device'))
      return answers.device?.() ?? new Response(null, { status: 404 })
    if (path.endsWith('/auth/pin')) {
      const answer = answers.pin?.() ?? new Response(null, { status: 404 })
      if (answer.status === 200) inside = true
      return answer
    }
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderAt(path: string = SIGN_IN_PATH) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

// The PIN screen arrives once the loader has read the device.
async function openPin() {
  return screen.findByRole('heading', { name: 'Bienvenido de nuevo' })
}

function typePin(pin: string) {
  for (const digit of pin) fireEvent.click(screen.getByRole('button', { name: digit }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('login route with a remembered device', () => {
  it('opens the PIN screen first, and a correct PIN lands on the dashboard', async () => {
    stubAuth({ device: () => json(200, DEVICE_BODY), pin: () => json(200, {}) })
    const router = renderAt()

    await openPin()
    typePin('1234')

    // The lock and the spinner play first, about four seconds, as the email sign-in does.
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'), {
      timeout: 8000,
    })
  }, 15_000)

  it('"Usar correo y contraseña" leaves the PIN for the email form, and the options still offer the PIN', async () => {
    stubAuth({ device: () => json(200, DEVICE_BODY) })
    renderAt()

    await openPin()
    fireEvent.click(screen.getByRole('button', { name: 'Usar correo y contraseña' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))

    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(
      (screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement).disabled,
    ).toBe(false)
  })

  it('"Continuar con PIN" on the options returns to the PIN screen', async () => {
    stubAuth({ device: () => json(200, DEVICE_BODY) })
    renderAt()

    await openPin()
    fireEvent.click(screen.getByRole('button', { name: 'Usar correo y contraseña' }))
    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar con PIN' }))

    expect(await openPin()).toBeTruthy()
  })

  it('a refused device leaves the PIN for the email form, with the revoked notice, and the PIN goes off', async () => {
    stubAuth({
      device: () => json(200, DEVICE_BODY),
      pin: () => json(401, { error: { code: 'device_revoked' } }),
    })
    renderAt()

    await openPin()
    typePin('1234')

    expect(await screen.findByText(REVOKED_NOTICE)).toBeTruthy()
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(
      (screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('forgetting the device on the PIN screen leads to the email form, and the PIN goes off', async () => {
    const fetchMock = stubAuth({
      device: () => json(200, DEVICE_BODY),
      forget: () => new Response(null, { status: 204 }),
    })
    renderAt()

    await openPin()
    fireEvent.click(screen.getByRole('button', { name: 'Olvidar este dispositivo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Olvidar dispositivo' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })
    expect(
      (screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })
})

describe('login route without a usable device', () => {
  it('a device the API no longer accepts opens the email form with the revoked notice', async () => {
    stubAuth({ device: () => new Response(null, { status: 401 }) })
    renderAt()

    expect(await screen.findByText(REVOKED_NOTICE)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
  })

  it('with no remembered device, the email form opens and the PIN option is off', async () => {
    stubAuth({ device: () => new Response(null, { status: 404 }) })
    renderAt()

    expect(await screen.findByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })
})
