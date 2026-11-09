// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ResetRoute } from './ResetRoute'
import { magicLinkLoader } from './magic-route'
import { LOGIN_ROUTE, RESET_ROUTE } from './routes'

const TOKEN = 'abc123'
const NEW = 'una-clave-nueva-1'
const SHORT_MESSAGE = 'La contraseña debe tener al menos 10 caracteres.'
const MISMATCH = 'Las contraseñas no coinciden.'
const SERVER = 'Algo ha ido mal en el servidor. Inténtalo de nuevo en unos minutos.'
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

// Opens the reset link: the token in the fragment, then the route inside a router.
function openReset(hash = `#token=${TOKEN}`) {
  window.history.replaceState(null, '', `/auth/reset${hash}`)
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

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const resetCalls = (fetchMock: ReturnType<typeof answer>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/password/reset'))

const field = (name: 'new' | 'repeat') =>
  document.querySelector(
    name === 'new' ? 'input[name="password"]' : 'input[name="repeat"]',
  ) as HTMLInputElement

// Fills the form and presses the button, as a visitor does.
function submitPasswords(password: string, repeat = password) {
  fireEvent.change(field('new'), { target: { value: password } })
  fireEvent.change(field('repeat'), { target: { value: repeat } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))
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

describe('the reset route', () => {
  it('removes the token from the address before the request is sent', async () => {
    let addressDuringRequest = ''
    answer(() => {
      addressDuringRequest = window.location.hash
      return new Promise<Response>(() => {})
    })
    openReset()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )
    submitPasswords(NEW)

    await waitFor(() => expect(addressDuringRequest).toBe(''))
    expect(window.location.href).not.toContain(TOKEN)
  })

  it('never keeps the token or the password in browser storage', async () => {
    answer(json(204))
    const router = openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Contraseña cambiada' })).toBeTruthy(),
    )
    const stored = JSON.stringify({ ...localStorage, ...sessionStorage })
    expect(localStorage.length + sessionStorage.length).toBe(0)
    expect(stored).not.toContain(TOKEN)
    expect(stored).not.toContain(NEW)
    expect(router.state.location.pathname).toBe(RESET_ROUTE)
  })

  it('a successful reset clears the form and leads to the login page, which skips the PIN', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    answer(json(204))
    const router = openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Contraseña cambiada' })).toBeTruthy(),
    )
    expect(field('new')).toBeNull()
    await vi.advanceTimersByTimeAsync(2600)
    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ passwordReset: true })
  })

  it('shows the reasons of a weak password under the new password field', async () => {
    answer(json(422, { error: { code: 'weak_password', reasons: ['no_digit', 'too_common'] } }))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords('solo-letras-aqui')

    expect(await screen.findByText('Incluye al menos un número.')).toBeTruthy()
    expect(screen.getByText('La contraseña no es válida.')).toBeTruthy()
  })

  it('shows the expired state only, with a button to ask for a new link', async () => {
    answer(json(410))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    expect(
      await screen.findByRole('heading', { name: 'Este enlace ha caducado o ya se usó.' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Pedir un enlace nuevo' })).toBeTruthy()
    expect(screen.queryByText(SERVER)).toBeNull()
  })

  it('an expired link goes to the forgot-password view on the login page', async () => {
    answer(json(410))
    const router = openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )
    submitPasswords(NEW)
    fireEvent.click(await screen.findByRole('button', { name: 'Pedir un enlace nuevo' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(LOGIN_ROUTE))
    expect(router.state.location.state).toEqual({ start: 'reset' })
  })

  it('shows the invalid-link state for a 400', async () => {
    answer(json(400))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
  })

  it('shows the no-access state for a 403', async () => {
    answer(json(403))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    expect(
      await screen.findByRole('heading', { name: 'Esta cuenta no tiene acceso al panel' }),
    ).toBeTruthy()
  })

  it('a server error shows only the server toast, and the form stays', async () => {
    answer(json(500))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    expect(await screen.findByText(SERVER)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Enlace no válido.' })).toBeNull()
  })

  it('a dropped connection says it could not connect', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)

    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy()
  })

  it('a password shorter than 10 characters is refused in the field, and nothing is sent', async () => {
    const fetchMock = answer(json(204))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords('corta')

    expect(await screen.findByText(SHORT_MESSAGE)).toBeTruthy()
    expect(resetCalls(fetchMock)).toHaveLength(0)
  })

  it('a repeated password that does not match is refused, and nothing is sent', async () => {
    const fetchMock = answer(json(204))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW, 'otra-clave-distinta')

    expect(await screen.findByText(MISMATCH)).toBeTruthy()
    expect(resetCalls(fetchMock)).toHaveLength(0)
  })

  it('a double click sends only one request', async () => {
    const fetchMock = answer(() => new Promise<Response>(() => {}))
    openReset()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Guardar contraseña' })).toBeTruthy(),
    )

    submitPasswords(NEW)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }))

    await waitFor(() => expect(resetCalls(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(resetCalls(fetchMock)).toHaveLength(1)
  })

  it('with no token in the address, shows the invalid-link state and sends nothing', async () => {
    const fetchMock = answer(json(204))
    openReset('')

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
