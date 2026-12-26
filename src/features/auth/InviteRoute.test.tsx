// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import {
  acceptCalls,
  answer,
  completeSteps,
  enterPassword,
  json,
  LOGIN_BODY,
  openInvite,
  TOKEN,
} from '../../test/invite-harness'

const PASSWORD = 'Pulpo-a-feira-2026'

beforeEach(() => {
  // A finished sign-in leaves the time of the last use; the next case starts without it.
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

describe('the invitation route', () => {
  it('removes the token from the address before any request is sent', async () => {
    let addressDuringRequest = 'not sent'
    answer(() => {
      addressDuringRequest = window.location.hash
      return new Promise<Response>(() => {})
    })
    openInvite()
    await completeSteps(PASSWORD)

    await waitFor(() => expect(addressDuringRequest).toBe(''))
    expect(window.location.href).not.toContain(TOKEN)
  })

  it('shows the invalid-link screen and sends nothing when the fragment has no valid token', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite('#token=too-short')

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
    expect(screen.queryByLabelText('Contraseña nueva')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the invalid-link screen when the address has no token at all', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite('')

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks for a password of 8 to 128 characters before it moves to the PIN', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword('corta-1')

    expect((await screen.findByRole('alert')).textContent).toBe(
      'La contraseña debe tener entre 8 y 128 caracteres.',
    )
    expect(screen.getByRole('heading', { name: 'Crea tu contraseña' })).toBeTruthy()
    expect(acceptCalls(fetchMock)).toHaveLength(0)
  })

  it('refuses a password longer than 128 characters without sending anything', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword('x'.repeat(129))

    expect((await screen.findByRole('alert')).textContent).toBe(
      'La contraseña debe tener entre 8 y 128 caracteres.',
    )
    expect(acceptCalls(fetchMock)).toHaveLength(0)
  })

  it('sends a password made of markup as plain text, unchanged', async () => {
    const hostile = '<img src=x onerror=alert(1)>-Pulpo-2026'
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await completeSteps(hostile)

    await waitFor(() => expect(acceptCalls(fetchMock)).toHaveLength(1))
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body)).password).toBe(hostile)
    expect(document.querySelector('img[src="x"]')).toBeNull()
  })

  it('moves to the PIN step with the password kept in memory only', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword(PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Elige tu PIN' })).toBeTruthy()
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })

  it('sends the token, password, PIN and name together, then shows the success screen', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Todo listo, Iria Pereira' })).toBeTruthy()
    const [, init] = acceptCalls(fetchMock)[0]
    expect(JSON.parse(String(init?.body))).toEqual({
      token: TOKEN,
      password: PASSWORD,
      pin: '1357',
      display_name: 'Iria Pereira',
    })
  })

  it('goes to the dashboard from the success screen', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await completeSteps(PASSWORD)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Dashboard page')).toBeTruthy()
  })

  it('goes to the dashboard on its own once the success screen has stayed a moment', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByText('Dashboard page', {}, { timeout: 4000 })).toBeTruthy()
  })

  it('moves focus to the heading of each new step', async () => {
    answer(json(200, LOGIN_BODY))
    openInvite()
    await enterPassword(PASSWORD)
    const pinHeading = await screen.findByRole('heading', { name: 'Elige tu PIN' })

    expect(document.activeElement).toBe(pinHeading)
  })

  it('sends the visitor to the expired screen when the link has expired', async () => {
    answer(json(410, { error: { code: 'link_expired', message: 'Link expired' } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByRole('heading', { name: 'La invitación ha caducado' })).toBeTruthy()
    expect(
      screen.getByText('Las invitaciones duran 48 horas. Pide a tu responsable que te envíe otra.'),
    ).toBeTruthy()
  })

  it('sends the visitor to the invalid-link screen when the server refuses the link', async () => {
    answer(json(400, { error: { code: 'invalid_link', message: 'Link is not valid' } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect(await screen.findByRole('heading', { name: 'Enlace no válido.' })).toBeTruthy()
  })

  it('shows the no-access screen when the account has no panel access', async () => {
    answer(json(403, { error: { code: 'no_panel_access', message: 'No access' } }))
    openInvite()
    await completeSteps(PASSWORD)

    expect(
      await screen.findByRole('heading', { name: 'Esta cuenta no tiene acceso al panel' }),
    ).toBeTruthy()
  })

  it('sends the visitor back to sign-in from the invalid-link screen', async () => {
    openInvite('')
    fireEvent.click(await screen.findByRole('button', { name: 'Volver al inicio de sesión' }))

    expect(await screen.findByText('Login page')).toBeTruthy()
  })
})
