// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { EMAIL_ERROR } from './validation'

const accept = async () => ({ ok: true as const })
const json = (status: number) => new Response(null, { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const SLOW = { timeout: 8000 }
const SENT =
  'Si el email pertenece al equipo, te hemos enviado un enlace para crear una contraseña nueva.'
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

function answerReset(response: () => Promise<Response> | Response) {
  const fetchMock = vi.fn<typeof fetch>(async (input) =>
    String(input).endsWith('/api/v1/staff/auth/password/forgot') ? response() : json(404),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const resetCalls = (fetchMock: ReturnType<typeof answerReset>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/password/forgot'))

// Opens the forgot-password view from the password form's link.
async function openReset() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  fireEvent.click(button('¿Olvidaste la contraseña?'))
  await waitFor(() => expect(panel().dataset.panel).toBe('reset'), SLOW)
}

const typeEmail = (email: string) =>
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: email },
  })

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the forgot-password view', () => {
  it('opens from the password form, with the heading, the copy, the email and the two actions', async () => {
    answerReset(() => json(202))
    await openReset()

    expect(screen.getByRole('heading', { level: 1, name: 'Restablecer contraseña' })).toBeTruthy()
    expect(
      screen.getByText(
        'Escribe tu correo del equipo y te enviaremos un enlace para crear una contraseña nueva.',
      ),
    ).toBeTruthy()
    expect(screen.getByLabelText('Correo electrónico')).toBeTruthy()
    expect(button('Enviar enlace')).toBeTruthy()
    expect(button('Volver')).toBeTruthy()
  })

  it('shows the email error and sends nothing for an invalid address', async () => {
    const fetchMock = answerReset(() => json(202))
    await openReset()

    typeEmail('no-es-un-correo')
    fireEvent.click(button('Enviar enlace'))

    expect(await screen.findByText(EMAIL_ERROR)).toBeTruthy()
    expect(resetCalls(fetchMock)).toHaveLength(0)
    expect(panel().dataset.panel).toBe('reset')
  })

  it('shows the same neutral message for a known and for an unknown email', async () => {
    answerReset(() => json(202))
    await openReset()
    typeEmail('ana@praza.es')
    fireEvent.click(button('Enviar enlace'))
    const known = await screen.findByText(SENT, {}, SLOW)
    const knownText = known.textContent
    cleanup()

    answerReset(() => json(202))
    await openReset()
    typeEmail('nadie@praza.es')
    fireEvent.click(button('Enviar enlace'))
    const unknown = await screen.findByText(SENT, {}, SLOW)

    expect(unknown.textContent).toBe(knownText)
  })

  it('moves to the sent screen after a 202', async () => {
    answerReset(() => json(202))
    await openReset()
    typeEmail('ana@praza.es')

    fireEvent.click(button('Enviar enlace'))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Revisa tu correo' }, SLOW),
    ).toBeTruthy()
    expect(panel().dataset.panel).toBe('reset-sent')
  })

  it('stays on the form with a toast when the API rate-limits', async () => {
    answerReset(() => json(429))
    await openReset()
    typeEmail('ana@praza.es')

    fireEvent.click(button('Enviar enlace'))

    expect(
      await screen.findByText('Demasiados intentos. Espera unos minutos.', {}, SLOW),
    ).toBeTruthy()
    expect(panel().dataset.panel).toBe('reset')
  })

  it('says the connection is down only when the request never reached the API', async () => {
    answerReset(() => Promise.reject(new TypeError('Failed to fetch')))
    await openReset()
    typeEmail('ana@praza.es')

    fireEvent.click(button('Enviar enlace'))

    expect(await screen.findByText(UNAVAILABLE, {}, SLOW)).toBeTruthy()
  })

  it('sends one request however many times the button is pressed', async () => {
    const fetchMock = answerReset(() => new Promise<Response>(() => {}))
    await openReset()
    typeEmail('ana@praza.es')

    fireEvent.click(button('Enviar enlace'))
    fireEvent.click(button('Enviar enlace'))

    await waitFor(() => expect(resetCalls(fetchMock)).toHaveLength(1))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(resetCalls(fetchMock)).toHaveLength(1)
  })

  it('Volver goes back to the password form', async () => {
    answerReset(() => json(202))
    await openReset()

    fireEvent.click(button('Volver'))

    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    expect(screen.getByLabelText('Contraseña', { exact: true })).toBeTruthy()
  })
})
