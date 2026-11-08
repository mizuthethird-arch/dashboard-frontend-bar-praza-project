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

// The request is accepted; the code call answers with the given response.
function answerCode(verify: () => Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/magic-link')) return json(202)
      if (path.endsWith('/magic-link/verify')) return verify()
      return json(404)
    }),
  )
}

async function openCodeScreen(onSignedIn = vi.fn()) {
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

describe('the code screen refuses what it must', () => {
  it('a valid code for any other role goes on to the dashboard, like the other sign-ins', async () => {
    answerCode(() =>
      json(200, {
        user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
        staff: { id: 's1', venueId: 'v1', role: 'bartender' },
      }),
    )
    const onSignedIn = vi.fn()
    await openCodeScreen(onSignedIn)

    typeCode('123456')

    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('/dashboard'), { timeout: 15_000 })
  }, 20_000)

  it('a code refused as having no panel access says so', async () => {
    answerCode(() => json(403))
    await openCodeScreen()

    typeCode('123456')

    expect(await screen.findByText('Esta cuenta no tiene acceso al panel', {}, SLOW)).toBeTruthy()
  })

  it('drops an answer for a code the visitor has moved on from by asking for a new link', async () => {
    let answerLater!: (response: Response) => void
    const pending = new Promise<Response>((resolve) => (answerLater = resolve))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input)
        if (path.endsWith('/magic-link')) return json(202)
        if (path.endsWith('/magic-link/verify')) return pending
        return json(404)
      }),
    )
    await openCodeScreen()
    typeCode('123456')

    // Back to the form, and a new request: the old code answer no longer counts.
    fireEvent.click(button('Volver'))
    await waitFor(() => expect(panel().dataset.panel).toBe('magic'), SLOW)
    fireEvent.change(document.querySelector('input[name="email"]') as HTMLInputElement, {
      target: { value: 'ana@praza.es' },
    })
    fireEvent.click(button('Enviar enlace mágico'))
    answerLater(json(400, { error: { code: 'invalid_code' }, attempts_left: 1 }))

    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText('Código incorrecto. Te queda 1 intento.')).toBeNull()
  })
})
