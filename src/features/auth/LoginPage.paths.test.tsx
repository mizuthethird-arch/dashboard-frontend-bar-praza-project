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
const SLOW = { timeout: 8000 }

function api(verify: () => Response) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = String(input)
    if (path.endsWith('/magic-link')) return json(202)
    if (path.endsWith('/magic-link/verify')) return verify()
    if (path.endsWith('/password/forgot')) return json(202)
    return json(404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const verifyCalls = (fetchMock: ReturnType<typeof api>) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/magic-link/verify'))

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

function typeCode(code: string) {
  code
    .split('')
    .forEach((digit, index) => fireEvent.change(boxes()[index], { target: { value: digit } }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the other ways out of the code and reset screens', () => {
  it('a code that failed on the server can be sent again with the button', async () => {
    const fetchMock = api(() => json(500))
    await openCodeScreen()

    typeCode('123456')
    await screen.findByText(/Algo ha ido mal en el servidor/, {}, SLOW)
    fireEvent.click(button('Iniciar sesión'))

    await waitFor(() => expect(verifyCalls(fetchMock)).toHaveLength(2), SLOW)
  })

  it('a refused panel access leads to the sign-in options', async () => {
    api(() => json(403))
    await openCodeScreen()

    typeCode('123456')
    fireEvent.click(await screen.findByRole('button', { name: 'Volver al inicio de sesión' }, SLOW))

    await waitFor(() => expect(panel().dataset.panel).toBe('options'), SLOW)
  })

  it('Volver on the confirmation of a reset request goes back to the email form', async () => {
    api(() => json(202))
    render(<LoginPage authenticate={accept} onSignedIn={vi.fn()} />)
    fireEvent.click(button('Continuar con correo'))
    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
    fireEvent.click(button('¿Olvidaste la contraseña?'))
    await waitFor(() => expect(panel().dataset.panel).toBe('reset'), SLOW)
    fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.click(button('Enviar enlace'))
    await waitFor(() => expect(panel().dataset.panel).toBe('reset-sent'), SLOW)

    fireEvent.click(button('Volver'))

    await waitFor(() => expect(panel().dataset.panel).toBe('email'), SLOW)
  })
})
