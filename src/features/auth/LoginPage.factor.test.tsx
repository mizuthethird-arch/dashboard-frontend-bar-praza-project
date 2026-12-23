// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { AuthOutcome } from './api'
import { LoginPage } from './LoginPage'
import type { LoginOptions } from './useLoginMachine'

const SLOW = { timeout: 8000 }
const NEEDS_CODE: AuthOutcome = { ok: false, message: '', needsSecondFactor: true }
const panel = () => (document.querySelector('[data-panel]') as HTMLElement).dataset.panel
const shows = (view: string) => waitFor(() => expect(panel()).toBe(view), SLOW)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const field = (name: string) => document.querySelector(`input[name="${name}"]`) as HTMLInputElement

function typeCode(code: string) {
  const boxes = screen
    .getAllByRole('textbox')
    .filter((box) => box.getAttribute('aria-label')?.startsWith('Dígito '))
  boxes.forEach((box, index) => fireEvent.change(box, { target: { value: code[index] } }))
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'credentials')
})

async function openSecondFactor(authenticate: Mock<LoginOptions['authenticate']>) {
  render(<LoginPage authenticate={authenticate} onSignedIn={vi.fn()} />)
  press('Continuar con correo')
  await shows('email')
  fireEvent.change(field('email'), { target: { value: 'ana@praza.es' } })
  fireEvent.change(field('password'), { target: { value: 'a-long-password' } })
  fireEvent.submit(field('email').form as HTMLFormElement)
  await shows('second-factor')
}

describe('the second step of the sign-in', () => {
  it('sends the code with the password again, and goes on when it is right', async () => {
    const authenticate = vi
      .fn<LoginOptions['authenticate']>()
      .mockResolvedValueOnce(NEEDS_CODE)
      .mockResolvedValueOnce({ ok: false, message: 'El código no es válido.' })
      .mockResolvedValue({ ok: true })
    await openSecondFactor(authenticate)

    typeCode('111111')
    press('Verificar')
    expect(await screen.findByText('El código no es válido.')).toBeTruthy()
    expect(panel()).toBe('second-factor')
    typeCode('123456')
    press('Verificar')
    await shows('lock')
    expect(authenticate.mock.calls.at(-1)?.slice(0, 2)).toEqual(['ana@praza.es', 'a-long-password'])
    expect(authenticate.mock.calls.at(-1)).toContainEqual({ code: '123456' })
  })

  it('takes a recovery code when the phone is lost', async () => {
    const authenticate = vi
      .fn<LoginOptions['authenticate']>()
      .mockResolvedValueOnce(NEEDS_CODE)
      .mockResolvedValue({ ok: true })
    await openSecondFactor(authenticate)
    press('Usar un código de recuperación')
    const input = screen.getByLabelText('Código de recuperación')
    fireEvent.change(input, { target: { value: 'short' } })
    fireEvent.submit((input as HTMLInputElement).form as HTMLFormElement)
    expect(authenticate).toHaveBeenCalledTimes(1)
    fireEvent.change(input, { target: { value: ' AAAA-BBBB ' } })
    press('Entrar')
    await shows('lock')
    expect(authenticate.mock.calls.at(-1)).toContainEqual({ recovery_code: 'AAAA-BBBB' })
  })

  it('goes back to the form', async () => {
    await openSecondFactor(vi.fn().mockResolvedValue(NEEDS_CODE))
    press('Volver')
    await shows('email')
  })
})

describe('the sign-in with a passkey', () => {
  const get = vi.fn()
  const answers = vi.fn<(path: string) => Response>()

  beforeEach(() => {
    get.mockReset().mockResolvedValue({ toJSON: () => ({ id: 'cred' }) })
    answers.mockReset().mockImplementation(() => new Response('{}', { status: 200 }))
    vi.stubGlobal(
      'PublicKeyCredential',
      class {
        static parseRequestOptionsFromJSON = (options: object) => options
      },
    )
    Object.defineProperty(navigator, 'credentials', { value: { get }, configurable: true })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => answers(url)),
    )
  })

  async function start() {
    render(<LoginPage authenticate={vi.fn()} onSignedIn={vi.fn()} />)
    press('Entrar con llave de acceso')
    await shows('passkey')
  }

  it('signs in when the device answers', async () => {
    await start()
    await shows('lock')
    expect(fetch).toHaveBeenLastCalledWith(
      '/api/v1/auth/passkey',
      expect.objectContaining({ body: JSON.stringify({ response: { id: 'cred' } }) }),
    )
  })

  it('signs in when the device answers before the panel has moved', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const onSignedIn = vi.fn()
    render(<LoginPage authenticate={vi.fn()} onSignedIn={onSignedIn} />)
    press('Entrar con llave de acceso')
    await waitFor(() => expect(onSignedIn).toHaveBeenCalled(), SLOW)
  }, 10_000)

  it('offers another try, or the email, when it is cancelled', async () => {
    get.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
    await start()
    expect(await screen.findByText('Has cancelado o el tiempo se ha agotado.')).toBeTruthy()
    get.mockResolvedValueOnce(null)
    press('Volver a intentarlo')
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar con correo' }))
    await shows('email')
  })

  it.each([
    ['/api/v1/auth/passkey/options', 503, /No pudimos conectar/],
    ['/api/v1/auth/passkey', 502, /No pudimos conectar/],
    ['/api/v1/auth/passkey', 401, /no abre ninguna cuenta/],
  ])('says why when %s answers %i', async (path, status, words) => {
    answers.mockImplementation((url) =>
      url === path ? new Response('{}', { status }) : new Response('{}', { status: 200 }),
    )
    await start()
    expect(await screen.findByText(words)).toBeTruthy()
    press('Volver')
    await shows('options')
  })

  it('stays on the page left for another one when the device answers late', async () => {
    let answer: (credential: null) => void = () => {}
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await start()
    await waitFor(() => expect(get).toHaveBeenCalled())
    press('Volver')
    await shows('options')
    answer(null)
    await Promise.resolve()
    expect(panel()).toBe('options')
  })
})
