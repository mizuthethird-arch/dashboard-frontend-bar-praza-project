// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import type { AuthOutcome } from './api'
import { EMAIL_ERROR, PASSWORD_INVALID_ERROR, PASSWORD_SHORT_ERROR } from './validation'
import { LOCK_MS } from './sign-in-timing'

// Security requirements as tests (ISO 27001 A.8.26). Every test name starts with [SEC] and
// the requirement id, so an auditor can find the evidence by searching for either.

const VALID_PASSWORD = 'una-clave-larga-1'
const XSS = '<script>alert(1)</script>'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

// Reduced motion swaps views at once, so these tests do not wait for the slide.
function reduceMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
  }))
}

const accept = (): Promise<AuthOutcome> => Promise.resolve({ ok: true })

function openPasswordView(onSignedIn?: () => void, authenticate = accept) {
  reduceMotion()
  render(<LoginPage authenticate={authenticate} onSignedIn={onSignedIn} />)
  fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
}

function openMagicView() {
  openPasswordView()
  fireEvent.click(screen.getByRole('button', { name: 'Entrar con un enlace por email' }))
}

const panel = () => document.querySelector('[data-panel]')?.getAttribute('data-panel')
const emailInput = () => screen.getByLabelText('Correo electrónico') as HTMLInputElement
const passwordInput = () => screen.getByLabelText('Contraseña') as HTMLInputElement
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } })
const submit = (input: HTMLInputElement) =>
  fireEvent.submit(input.closest('form') as HTMLFormElement)

describe('[SEC] REQ-FORM-1: a form never submits while validation fails', () => {
  it.each(['', 'not-an-email', 'test@<script>', XSS, 'ana@praza.es\u0000'])(
    'keeps the password form on screen for the email %j',
    (email) => {
      const onSignedIn = vi.fn()
      openPasswordView(onSignedIn)
      type(emailInput(), email)
      type(passwordInput(), VALID_PASSWORD)

      submit(emailInput())

      expect(panel()).toBe('email')
      expect(screen.getByRole('alert').textContent).toBe(EMAIL_ERROR)
      expect(emailInput().getAttribute('aria-invalid')).toBe('true')
      expect(onSignedIn).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['too short', 'corta', PASSWORD_SHORT_ERROR],
    ['empty', '', PASSWORD_SHORT_ERROR],
    ['with a null byte', `${VALID_PASSWORD}\u0000`, PASSWORD_INVALID_ERROR],
  ])('keeps the password form on screen for a password %s', (_label, password, message) => {
    openPasswordView()
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), password)

    submit(passwordInput())

    expect(panel()).toBe('email')
    expect(screen.getByRole('alert').textContent).toBe(message)
    expect(passwordInput().getAttribute('aria-invalid')).toBe('true')
    expect(emailInput().getAttribute('aria-invalid')).toBeNull()
  })

  it('reports both fields at once and moves focus to the first invalid one', () => {
    openPasswordView()
    type(emailInput(), 'nope')
    type(passwordInput(), 'corta')

    submit(emailInput())

    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
      EMAIL_ERROR,
      PASSWORD_SHORT_ERROR,
    ])
    expect(document.activeElement).toBe(emailInput())
  })

  it('focuses the password when only the password is invalid', () => {
    openPasswordView()
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), 'corta')

    submit(passwordInput())

    expect(document.activeElement).toBe(passwordInput())
  })

  it('clears an error as soon as the visitor edits the field', () => {
    openPasswordView()
    type(emailInput(), 'nope')
    type(passwordInput(), VALID_PASSWORD)
    submit(emailInput())
    expect(screen.getByRole('alert')).toBeTruthy()

    type(emailInput(), 'ana@praza.es')

    expect(screen.queryByRole('alert')).toBeNull()
    expect(emailInput().getAttribute('aria-invalid')).toBeNull()
  })

  it('starts the sign-in sequence once both fields are valid', async () => {
    vi.useFakeTimers()
    openPasswordView()
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), VALID_PASSWORD)

    submit(emailInput())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(panel()).toBe('lock')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOCK_MS)
    })
    expect(panel()).toBe('loading')
  })

  it.each(['', 'not-an-email', 'test@<script>', XSS])(
    'keeps the magic link form on screen for the email %j',
    (email) => {
      openMagicView()
      type(emailInput(), email)

      submit(emailInput())

      expect(panel()).toBe('magic')
      expect(screen.getByRole('alert').textContent).toBe(EMAIL_ERROR)
    },
  )

  it('moves the magic link form on only for a valid email', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 202 })),
    )
    openMagicView()
    type(emailInput(), 'ana@praza.es')

    submit(emailInput())

    await waitFor(() => expect(panel()).toBe('sent'), { timeout: 5000 })
  })
})

describe('[SEC] REQ-FORM-2: preventDefault stops a reload that would leak data in the URL', () => {
  it.each([
    ['invalid password form', 'nope', 'corta'],
    ['valid password form', 'ana@praza.es', VALID_PASSWORD],
  ])('cancels the native submit of the %s', (_label, email, password) => {
    openPasswordView()
    type(emailInput(), email)
    type(passwordInput(), password)

    // fireEvent returns false when the handler called preventDefault.
    expect(submit(emailInput())).toBe(false)
  })

  it.each([
    ['invalid', 'nope'],
    ['valid', 'ana@praza.es'],
  ])('cancels the native submit of the %s magic link form', (_label, email) => {
    openMagicView()
    type(emailInput(), email)

    expect(submit(emailInput())).toBe(false)
  })

  it('never puts a typed value in the address bar', () => {
    const before = window.location.href
    openPasswordView()
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), VALID_PASSWORD)

    submit(emailInput())

    expect(window.location.href).toBe(before)
    expect(window.location.href).not.toContain('praza.es')
  })

  it('does not let the forms use GET or navigate on their own', () => {
    openPasswordView()

    const form = emailInput().closest('form') as HTMLFormElement
    expect(form.getAttribute('action')).toBeNull()
    expect(form.method).toBe('get')
    expect(form.noValidate).toBe(true)
  })
})

describe('[SEC] REQ-XSS: user input is rendered as text, never as markup', () => {
  it('keeps a script typed in the email field out of the page', () => {
    openPasswordView()
    type(emailInput(), XSS)
    type(passwordInput(), VALID_PASSWORD)

    submit(emailInput())

    expect(document.querySelector('script')).toBeNull()
    expect(document.body.innerHTML).not.toContain('<script')
    expect(screen.getByRole('alert').textContent).not.toContain('script')
    // The value stays inside the input and is not echoed anywhere else.
    expect(emailInput().value).toBe(XSS)
    expect(screen.getByRole('alert').innerHTML).toBe(EMAIL_ERROR)
  })

  it('does not echo the typed email on the "link sent" view', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 202 })),
    )
    openMagicView()
    type(emailInput(), 'ana@praza.es')
    submit(emailInput())

    await waitFor(() => expect(panel()).toBe('sent'), { timeout: 5000 })
    expect(document.body.textContent).not.toContain('ana@praza.es')
  })

  it('never reflects an event handler or an image payload from the field', () => {
    openMagicView()
    type(emailInput(), '<img src=x onerror=alert(1)>')

    submit(emailInput())

    expect(document.querySelector('img[onerror]')).toBeNull()
    expect(document.querySelector('[onerror]')).toBeNull()
  })
})

describe('[SEC] REQ-ERR: validation errors are generic and leak nothing', () => {
  const LEAKS =
    /no existe|not exist|registrad|usuario|cuenta no|incorrect|stack|trace|\bat \w+\(|error:/i

  it('answers every invalid email on the password form with the same fixed message', () => {
    openPasswordView()
    const seen = new Set<string>()
    for (const email of ['', 'ghost@', 'admin', XSS, 'ana@praza.es\u0000']) {
      type(emailInput(), email)
      type(passwordInput(), VALID_PASSWORD)
      submit(emailInput())
      seen.add(screen.getByRole('alert').textContent ?? '')
    }

    expect([...seen]).toEqual([EMAIL_ERROR])
    expect(EMAIL_ERROR).not.toMatch(LEAKS)
  })

  it('keeps the password messages free of internals and account hints', () => {
    expect(PASSWORD_SHORT_ERROR).not.toMatch(LEAKS)
    expect(PASSWORD_INVALID_ERROR).not.toMatch(LEAKS)
  })

  it('links each message to its field for screen readers', () => {
    openPasswordView()
    type(emailInput(), 'nope')
    type(passwordInput(), 'corta')
    submit(emailInput())

    for (const input of [emailInput(), passwordInput()]) {
      const id = input.getAttribute('aria-describedby') as string
      expect(document.getElementById(id)?.getAttribute('role')).toBe('alert')
    }
  })
})

describe('[SEC] REQ-AUTOFILL: inputs are labelled and told what they hold', () => {
  it('labels every field of the password form and sets its autocomplete', () => {
    openPasswordView()

    expect(emailInput().autocomplete).toBe('email')
    expect(emailInput().type).toBe('email')
    expect(passwordInput().autocomplete).toBe('current-password')
    expect(passwordInput().type).toBe('password')
  })

  it('labels the magic link field and sets its autocomplete', () => {
    openMagicView()

    expect(emailInput().autocomplete).toBe('email')
    expect(emailInput().type).toBe('email')
  })

  it('caps the input lengths so an oversized paste is stopped early', () => {
    openPasswordView()

    expect(emailInput().maxLength).toBe(254)
    expect(passwordInput().maxLength).toBe(128)
  })

  it('never renders the typed password as text', () => {
    openPasswordView()
    type(passwordInput(), VALID_PASSWORD)

    expect(passwordInput().type).toBe('password')
    expect(document.body.textContent).not.toContain(VALID_PASSWORD)
  })
})

describe('[SEC] REQ-AUTH: the credentials only go to the API, and only when valid', () => {
  const flush = (ms = 0) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms)
    })

  it.each(['', 'not-an-email', XSS, 'ana@praza.es\u0000'])(
    'never calls the API for the invalid email %j',
    (email) => {
      const authenticate = vi.fn(accept)
      openPasswordView(undefined, authenticate)
      type(emailInput(), email)
      type(passwordInput(), VALID_PASSWORD)

      submit(emailInput())

      expect(authenticate).not.toHaveBeenCalled()
    },
  )

  it('never calls the API for an invalid password', () => {
    const authenticate = vi.fn(accept)
    openPasswordView(undefined, authenticate)
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), 'corta')

    submit(passwordInput())

    expect(authenticate).not.toHaveBeenCalled()
  })

  it('does not keep the password on screen or in the address after a refusal', async () => {
    vi.useFakeTimers()
    const refuse = (): Promise<AuthOutcome> =>
      Promise.resolve({ ok: false, message: 'No pudimos iniciar sesión.' })
    const before = window.location.href
    openPasswordView(undefined, refuse)
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), VALID_PASSWORD)
    submit(emailInput())
    await flush()

    expect(panel()).toBe('email')
    expect(passwordInput().value).toBe('')
    expect(document.body.innerHTML).not.toContain(VALID_PASSWORD)
    expect(window.location.href).toBe(before)
  })

  it('shows only the message the page was given, never anything from the server', async () => {
    vi.useFakeTimers()
    const refuse = (): Promise<AuthOutcome> =>
      Promise.resolve({ ok: false, message: 'Correo o contraseña incorrectos.' })
    openPasswordView(undefined, refuse)
    type(emailInput(), 'ana@praza.es')
    type(passwordInput(), VALID_PASSWORD)
    submit(emailInput())
    await flush()

    expect(screen.getByRole('alert').textContent).toBe('Correo o contraseña incorrectos.')
    expect(document.body.textContent).not.toMatch(/INVALID_CREDENTIALS|NOT_FOUND|stack/)
  })
})
