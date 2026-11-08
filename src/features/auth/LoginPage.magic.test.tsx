// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const SLOW = { timeout: 5000 }
const SENT = 'Si el email pertenece al equipo, te hemos enviado un enlace. Caduca en 15 minutos.'
const COOLDOWN = 'Reenviar en 60 s'

const allowMotion = () => vi.stubGlobal('matchMedia', () => ({ matches: false }))

function answer(response: Response | (() => Promise<Response>)) {
  const fetchMock = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

// Opens the magic form from the email view and types the email.
async function openMagic(email: string) {
  render(<LoginPage authenticate={accept} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  fireEvent.click(button('Entrar con un enlace por email'))
  await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: email },
  })
}

beforeEach(() => {
  allowMotion()
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the magic link form', () => {
  it('opens from the options action, with the email field and the remember checkbox', async () => {
    await openMagic('ana@praza.es')

    expect(document.querySelector('input[name="email"]')).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Recordar este dispositivo' })).toBeTruthy()
  })

  it('posts the email and the remember flag to the request endpoint', async () => {
    const fetchMock = answer(new Response(null, { status: 202 }))
    await openMagic('ana@praza.es')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Recordar este dispositivo' }))

    fireEvent.click(button('Enviar enlace mágico'))

    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/magic-link')
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'ana@praza.es',
      remember_device: true,
    })
  })

  it('shows the same message for a known email and an unknown one', async () => {
    answer(new Response(null, { status: 202 }))
    const known = await openMagic('ana@praza.es').then(() => {
      fireEvent.click(button('Enviar enlace mágico'))
      return screen.findByText(SENT, {}, SLOW)
    })
    const knownText = known.textContent
    cleanup()

    answer(new Response(null, { status: 202 }))
    await openMagic('nadie@praza.es')
    fireEvent.click(button('Enviar enlace mágico'))
    const unknown = await screen.findByText(SENT, {}, SLOW)

    expect(unknown.textContent).toBe(knownText)
  })

  it('says to try again later on a rate limit, and stays on the form', async () => {
    answer(json(429))
    await openMagic('ana@praza.es')

    fireEvent.click(button('Enviar enlace mágico'))

    expect(
      await screen.findByText('Demasiados intentos. Espera unos minutos.', {}, SLOW),
    ).toBeTruthy()
    expect(panel().dataset.panel).toBe('magic')
  })

  it('says the service is unavailable when the API cannot be reached, and stays on the form', async () => {
    answer(() => Promise.reject(new TypeError('Failed to fetch')))
    await openMagic('ana@praza.es')

    fireEvent.click(button('Enviar enlace mágico'))

    expect(
      await screen.findByText(
        'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
        {},
        SLOW,
      ),
    ).toBeTruthy()
    expect(panel().dataset.panel).toBe('magic')
  })
})

describe('the link-sent view', () => {
  async function sent() {
    answer(new Response(null, { status: 202 }))
    await openMagic('ana@praza.es')
    fireEvent.click(button('Enviar enlace mágico'))
    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
  }

  it('says the link is on its way, and when it expires', async () => {
    await sent()

    expect(screen.getByText(SENT)).toBeTruthy()
  })

  it('holds Reenviar for a 60-second cooldown before it can be pressed again', async () => {
    await sent()

    expect(button(COOLDOWN).disabled).toBe(true)
  })

  it('sends the same email again when Reenviar is pressed after the cooldown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await sent()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000)
      })
      const fetchMock = answer(new Response(null, { status: 202 }))

      fireEvent.click(screen.getByRole('button', { name: 'Reenviar' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
      expect(JSON.parse(init.body as string).email).toBe('ana@praza.es')
    } finally {
      vi.useRealTimers()
    }
  })
})
