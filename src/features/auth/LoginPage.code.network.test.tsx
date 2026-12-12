// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'

const accept = async () => ({ ok: true as const })
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })
const panel = () => document.querySelector('[data-panel]') as HTMLElement
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const boxes = () =>
  screen
    .getAllByRole('textbox')
    .filter((el) => el.getAttribute('aria-label')?.startsWith('Dígito ')) as HTMLInputElement[]
function typeCode(code: string) {
  code
    .split('')
    .forEach((digit, index) => fireEvent.change(boxes()[index], { target: { value: digit } }))
}
const SLOW = { timeout: 8000 }
const UNAVAILABLE = 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
  staff_id: 's1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Ana Ruiz',
  role,
})

// The request is accepted; the code call fails the connection; /me answers as the test says.
function answerNetwork(me: Response | (() => Response)) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/magic-link')) return json(202)
      if (path.endsWith('/magic-link/verify')) throw new TypeError('Failed to fetch')
      if (path.endsWith('/auth/me')) return typeof me === 'function' ? me() : me
      return json(404)
    }),
  )
}

async function openCodeScreen() {
  render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
  fireEvent.click(button('Continuar con correo'))
  await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  fireEvent.click(button('Entrar con un enlace por email'))
  await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
  fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
    target: { value: 'ana@praza.es' },
  })
  fireEvent.click(button('Enviar enlace mágico'))
  await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('a code that could not reach the API', () => {
  it('counts as signed in when /me says the visitor is, and goes on to the role home', async () => {
    const onSignedIn = vi.fn()
    answerNetwork(json(200, profile('kitchen')))
    render(<LoginPage authenticate={accept} onSignedIn={onSignedIn} />)
    fireEvent.click(button('Continuar con correo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(button('Entrar con un enlace por email'))
    await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
    fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.click(button('Enviar enlace mágico'))
    await waitFor(() => expect(panel().dataset.panel).toBe('sent'), SLOW)

    typeCode('123456')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('/dashboard'), { timeout: 15_000 })
  }, 20_000)

  it('shows the connection message when /me says no either', async () => {
    answerNetwork(json(401))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText(UNAVAILABLE, {}, SLOW)).toBeTruthy()
    expect(panel().dataset.panel).toBe('sent')
  })
})
