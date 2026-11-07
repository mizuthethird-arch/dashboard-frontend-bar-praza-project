// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LoginPage } from './LoginPage'
import { UNAVAILABLE_MESSAGE, type AuthOutcome } from './api'
import { LOADING_MS, LOCK_MS } from './sign-in-timing'

type Authenticate = (email: string, password: string) => Promise<AuthOutcome>

const accept = () => Promise.resolve({ ok: true as const })

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.theme
})

describe('LoginPage', () => {
  it('shows the team access heading and the brand name', () => {
    render(<LoginPage authenticate={accept} />)

    expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Bar Praza' })).toBeTruthy()
  })

  it('enables the email sign-in button', () => {
    render(<LoginPage authenticate={accept} />)

    const button = screen.getByRole('button', { name: 'Continuar con correo' }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
  })

  it('keeps the PIN sign-in button disabled', () => {
    render(<LoginPage authenticate={accept} />)

    const button = screen.getByRole('button', { name: 'Continuar con PIN' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('switches to the night theme and back', () => {
    render(<LoginPage authenticate={accept} />)

    fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
    expect(document.documentElement.dataset.theme).toBe('night')

    fireEvent.click(screen.getByRole('button', { name: 'Activar modo día' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('switches the theme without the reveal when reduced motion is preferred', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
    }))
    render(<LoginPage authenticate={accept} />)

    fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))

    expect(document.documentElement.dataset.theme).toBe('night')
  })

  it('renders every artwork figure once, as a decorative drawing', () => {
    render(<LoginPage authenticate={accept} />)

    const figures = Array.from(document.querySelectorAll('svg[data-figure]'))
    const names = figures.map((figure) => figure.getAttribute('data-figure')).sort()

    expect(names).toEqual(['arcs', 'bartender', 'hola', 'olive', 'pigeon', 'squiggle'])
    // The artwork is decoration: a screen reader must not announce six drawings.
    for (const figure of figures) {
      expect(figure.getAttribute('aria-hidden')).toBe('true')
      expect(figure.getAttribute('role')).toBeNull()
    }
  })

  it('spells the sign on the badge correctly', () => {
    render(<LoginPage authenticate={accept} />)

    // The exported artwork arrived with a double-encoded "¡"; the sign is part of
    // the Spanish copy, so it must read exactly like the reference.
    expect(document.querySelector('svg[data-figure="hola"] text')?.textContent).toBe('¡HOLA!')
  })

  it('keeps the figures and their colours driven by the theme', () => {
    render(<LoginPage authenticate={accept} />)

    const before = document.querySelectorAll('svg[data-figure]').length
    fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))

    // The drawing is the same markup in both themes; only the palette changes.
    expect(document.querySelectorAll('svg[data-figure]').length).toBe(before)
    expect(document.querySelector('html')?.dataset.theme).toBe('night')
  })

  it('associates the disabled PIN button with the explanation that enables it', () => {
    render(<LoginPage authenticate={accept} />)

    const pin = screen.getByRole('button', { name: 'Continuar con PIN' })
    expect((pin as HTMLButtonElement).disabled).toBe(true)

    const helpId = pin.getAttribute('aria-describedby')
    expect(helpId).toBeTruthy()
    const help = document.getElementById(helpId as string)
    expect(help?.textContent).toContain('El PIN se activa')
  })

  it('has a single level-one heading and the internal-use caption', () => {
    render(<LoginPage authenticate={accept} />)

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByText(/Uso interno/)).toBeTruthy()
  })

  describe('email sign-in view', () => {
    const openEmailView = () => {
      render(<LoginPage authenticate={accept} />)
      fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
    }

    it('opens from "Continuar con correo" with its own heading', () => {
      openEmailView()

      expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
      expect(screen.queryByRole('heading', { name: 'Acceso del equipo' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Continuar con PIN' })).toBeNull()
    })

    it('labels both fields and types them for the browser', () => {
      openEmailView()

      const email = screen.getByLabelText('Correo electrónico') as HTMLInputElement
      expect(email.type).toBe('email')
      expect(email.autocomplete).toBe('email')
      expect(email.required).toBe(true)
      expect(email.placeholder).toBe('nombre@praza.es')

      const password = screen.getByLabelText('Contraseña') as HTMLInputElement
      expect(password.type).toBe('password')
      expect(password.autocomplete).toBe('current-password')
      expect(password.required).toBe(true)
      expect(password.placeholder).toBe('Tu contraseña')
    })

    it('offers the submit button, the magic link and the forgotten password', () => {
      openEmailView()

      const submit = screen.getByRole('button', { name: 'Iniciar sesión' }) as HTMLButtonElement
      expect(submit.type).toBe('submit')
      expect(screen.getByRole('button', { name: 'Enviarme un enlace mágico' })).toBeTruthy()
      expect(screen.getByRole('button', { name: '¿Olvidaste la contraseña?' })).toBeTruthy()
      expect(screen.getByText(/Caduca en 15 minutos/)).toBeTruthy()
    })

    it('keeps the theme toggle available', () => {
      openEmailView()

      fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
      expect(document.documentElement.dataset.theme).toBe('night')
    })

    it('moves focus to the new heading so keyboard users land on it', () => {
      openEmailView()

      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    })

    it('goes back to the access options with "Volver"', () => {
      openEmailView()

      fireEvent.click(screen.getByRole('button', { name: 'Volver' }))

      expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Continuar con correo' })).toBeTruthy()
    })

    describe('magic link view', () => {
      const openMagicView = () => {
        openEmailView()
        fireEvent.click(screen.getByRole('button', { name: 'Enviarme un enlace mágico' }))
      }

      it('opens from "Enviarme un enlace mágico" with only the email field', () => {
        openMagicView()

        expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
        const email = screen.getByLabelText('Correo electrónico') as HTMLInputElement
        expect(email.type).toBe('email')
        expect(email.required).toBe(true)
        expect(screen.queryByLabelText('Contraseña')).toBeNull()
        expect(document.querySelector('[data-panel]')?.getAttribute('data-panel')).toBe('magic')
      })

      it('offers the "Enviar enlace mágico" submit button', () => {
        openMagicView()

        const send = screen.getByRole('button', {
          name: 'Enviar enlace mágico',
        }) as HTMLButtonElement
        expect(send.type).toBe('submit')
        expect(screen.queryByRole('button', { name: 'Enviarme un enlace mágico' })).toBeNull()
      })

      it('moves focus to the heading and goes back to the password view with "Volver"', () => {
        openMagicView()
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))

        fireEvent.click(screen.getByRole('button', { name: 'Volver' }))

        expect(screen.getByLabelText('Contraseña')).toBeTruthy()
      })

      it('does not reload the page when the form is submitted', () => {
        openMagicView()

        const form = screen.getByLabelText('Correo electrónico').closest('form') as HTMLFormElement

        expect(fireEvent.submit(form)).toBe(false)
      })
    })

    describe('link sent view', () => {
      const openSentView = () => {
        openEmailView()
        fireEvent.click(screen.getByRole('button', { name: 'Enviarme un enlace mágico' }))
        const email = screen.getByLabelText('Correo electrónico') as HTMLInputElement
        fireEvent.change(email, { target: { value: 'ana@praza.es' } })
        fireEvent.submit(email.closest('form') as HTMLFormElement)
      }

      it('opens when the magic link form is submitted', () => {
        openSentView()

        expect(screen.getByRole('heading', { level: 1, name: 'Revisa tu correo' })).toBeTruthy()
        expect(screen.getByText(/Te hemos enviado un enlace/)).toBeTruthy()
        expect(screen.getByText(/Caduca en 15 minutos/)).toBeTruthy()
        expect(document.querySelector('[data-panel]')?.getAttribute('data-panel')).toBe('sent')
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
      })

      it('offers to resend the link or to use the password instead', () => {
        openSentView()

        const resend = screen.getByRole('button', { name: 'Reenviar enlace' }) as HTMLButtonElement
        expect(resend.type).toBe('button')
        expect(screen.getByRole('button', { name: 'Usar contraseña' })).toBeTruthy()
      })

      it('goes back to the magic link view with "Reenviar enlace"', () => {
        openSentView()

        fireEvent.click(screen.getByRole('button', { name: 'Reenviar enlace' }))

        expect(screen.getByRole('button', { name: 'Enviar enlace mágico' })).toBeTruthy()
        expect(document.querySelector('[data-panel]')?.getAttribute('data-panel')).toBe('magic')
      })

      it('goes back to the magic link view with "Volver"', () => {
        openSentView()

        fireEvent.click(screen.getByRole('button', { name: 'Volver' }))

        expect(screen.getByRole('button', { name: 'Enviar enlace mágico' })).toBeTruthy()
      })

      it('goes to the password view with "Usar contraseña"', () => {
        openSentView()

        fireEvent.click(screen.getByRole('button', { name: 'Usar contraseña' }))

        expect(screen.getByLabelText('Contraseña')).toBeTruthy()
      })
    })

    describe('sign-in sequence', () => {
      const reducedMotion = () => {
        vi.useFakeTimers()
        vi.stubGlobal('matchMedia', (query: string) => ({
          matches: query.includes('prefers-reduced-motion'),
        }))
      }
      const panel = () => document.querySelector('[data-panel]') as HTMLElement
      const signIn = (
        onSignedIn?: () => void,
        settleMs = 0,
        authenticate: Authenticate = accept,
      ) => {
        render(<LoginPage authenticate={authenticate} onSignedIn={onSignedIn} />)
        fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
        act(() => {
          vi.advanceTimersByTime(settleMs)
        })
        fireEvent.change(screen.getByLabelText('Correo electrónico'), {
          target: { value: 'ana@praza.es' },
        })
        fireEvent.change(screen.getByLabelText('Contraseña'), {
          target: { value: 'una-clave-larga-1' },
        })
        fireEvent.submit(screen.getByLabelText('Correo electrónico').closest('form') as HTMLElement)
      }
      const wait = (ms: number) =>
        act(() => {
          vi.advanceTimersByTime(ms)
        })

      it('shows the lock view when the password form is submitted', () => {
        reducedMotion()
        signIn()

        expect(panel().dataset.panel).toBe('lock')
        expect(screen.getByRole('heading', { level: 1, name: 'Iniciando sesión' })).toBeTruthy()
        expect(document.querySelector('[data-lock]')).not.toBeNull()
        expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull()
      })

      it('lets the opening shackle draw outside the icon box', () => {
        reducedMotion()
        signIn()

        // The shackle lifts above the 24-unit frame; a clipped svg would cut it.
        expect(document.querySelector('[data-lock]')?.classList.contains('overflow-visible')).toBe(
          true,
        )
      })

      it('moves on to the spinner once the lock has opened', () => {
        reducedMotion()
        signIn()

        wait(LOCK_MS - 1)
        expect(panel().dataset.panel).toBe('lock')
        wait(1)

        expect(panel().dataset.panel).toBe('loading')
        expect(screen.getByRole('status').textContent).toContain('Entrando...')
        expect(document.querySelector('[data-spinner]')).not.toBeNull()
      })

      const flush = (ms = 0) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms)
        })
      const deferred = () => {
        let settle!: (outcome: AuthOutcome) => void
        const promise = new Promise<AuthOutcome>((resolve) => {
          settle = resolve
        })
        return { promise, settle }
      }

      it('asks the API with the email and the password that were typed', () => {
        reducedMotion()
        const authenticate = vi.fn(accept)
        signIn(undefined, 0, authenticate)

        expect(authenticate).toHaveBeenCalledTimes(1)
        expect(authenticate).toHaveBeenCalledWith('ana@praza.es', 'una-clave-larga-1')
      })

      it('keeps the spinner until the API has answered, however long that takes', async () => {
        reducedMotion()
        const request = deferred()
        const onSignedIn = vi.fn()
        signIn(onSignedIn, 0, () => request.promise)

        await flush(LOCK_MS)
        await flush(LOADING_MS + 60_000)
        expect(panel().dataset.panel).toBe('loading')
        expect(onSignedIn).not.toHaveBeenCalled()

        request.settle({ ok: true })
        await flush()

        expect(onSignedIn).toHaveBeenCalledTimes(1)
      })

      it('still plays the lock and the full spinner when the API answers at once', async () => {
        reducedMotion()
        const onSignedIn = vi.fn()
        signIn(onSignedIn)

        await flush(LOCK_MS - 1)
        expect(panel().dataset.panel).toBe('lock')
        await flush(1)
        await flush(LOADING_MS - 1)
        expect(onSignedIn).not.toHaveBeenCalled()
        await flush(1)
        await flush(LOADING_MS)

        expect(onSignedIn).toHaveBeenCalledTimes(1)
      })

      it.each([
        ['while the lock opens', 100],
        ['while the spinner runs', LOCK_MS + 100],
      ])('goes back to the form with the message when the API refuses %s', async (_label, at) => {
        reducedMotion()
        const request = deferred()
        const onSignedIn = vi.fn()
        signIn(onSignedIn, 0, () => request.promise)
        await flush(at)

        request.settle({ ok: false, message: 'No pudimos iniciar sesión.' })
        await flush()

        expect(panel().dataset.panel).toBe('email')
        expect(screen.getByRole('alert').textContent).toBe('No pudimos iniciar sesión.')
        expect(document.activeElement?.tagName).toBe('H1')

        await flush(LOCK_MS + LOADING_MS)
        expect(onSignedIn).not.toHaveBeenCalled()
        expect(panel().dataset.panel).toBe('email')
      })

      it('empties the password after a refusal and clears the message on the next try', async () => {
        reducedMotion()
        const authenticate = vi
          .fn<Authenticate>()
          .mockResolvedValueOnce({ ok: false, message: 'No pudimos iniciar sesión.' })
          .mockResolvedValueOnce({ ok: true })
        const onSignedIn = vi.fn()
        signIn(onSignedIn, 0, authenticate)
        await flush()

        expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe('')
        fireEvent.change(screen.getByLabelText('Correo electrónico'), {
          target: { value: 'ana@praza.es' },
        })
        fireEvent.change(screen.getByLabelText('Contraseña'), {
          target: { value: 'otra-clave-larga-2' },
        })
        fireEvent.submit(screen.getByLabelText('Correo electrónico').closest('form') as HTMLElement)

        expect(panel().dataset.panel).toBe('lock')
        expect(screen.queryByRole('alert')).toBeNull()
        await flush(LOCK_MS)
        await flush(LOADING_MS)
        expect(authenticate).toHaveBeenLastCalledWith('ana@praza.es', 'otra-clave-larga-2')
        expect(onSignedIn).toHaveBeenCalledTimes(1)
      })

      it('empties the password even when the refusal beats the slide out of the form', async () => {
        vi.useFakeTimers()
        vi.stubGlobal('matchMedia', () => ({ matches: false }))
        const refuse = () => Promise.resolve({ ok: false as const, message: 'No pudimos.' })
        signIn(undefined, 240, refuse)

        // The form is still on screen, sliding out, when the answer arrives.
        await flush(10)
        expect(panel().dataset.panel).toBe('email')
        await flush(240)

        expect(panel().dataset.panel).toBe('email')
        expect(screen.getByRole('alert').textContent).toBe('No pudimos.')
        expect((screen.getByLabelText('Contraseña') as HTMLInputElement).value).toBe('')
        expect((screen.getByLabelText('Correo electrónico') as HTMLInputElement).value).toBe('')
      })

      it('treats a request that throws as an unavailable service', async () => {
        reducedMotion()
        const onSignedIn = vi.fn()
        signIn(onSignedIn, 0, () => Promise.reject(new Error('boom')))
        await flush()

        expect(panel().dataset.panel).toBe('email')
        expect(screen.getByRole('alert').textContent).toBe(UNAVAILABLE_MESSAGE)
        expect(onSignedIn).not.toHaveBeenCalled()
      })

      it('ignores an answer that arrives after the page was left', async () => {
        reducedMotion()
        const request = deferred()
        const onSignedIn = vi.fn()
        signIn(onSignedIn, 0, () => request.promise)
        cleanup()

        request.settle({ ok: true })
        await flush(LOCK_MS)
        await flush(LOADING_MS)

        expect(onSignedIn).not.toHaveBeenCalled()
      })

      it('slides between the lock and the spinner when motion is allowed', () => {
        vi.useFakeTimers()
        vi.stubGlobal('matchMedia', () => ({ matches: false }))
        signIn(undefined, 240)
        wait(240)
        expect(panel().dataset.panel).toBe('lock')

        wait(LOCK_MS)
        expect(panel().dataset.motion).toBe('leave')
        wait(240)

        expect(panel().dataset.panel).toBe('loading')
        expect(panel().dataset.motion).toBe('enter')
      })

      it('stops the sequence when the page is left', () => {
        reducedMotion()
        const onSignedIn = vi.fn()
        signIn(onSignedIn)
        cleanup()

        wait(LOCK_MS + LOADING_MS + 1000)

        expect(onSignedIn).not.toHaveBeenCalled()
      })
    })

    describe('panel slide', () => {
      const stubMotion = (reduce: boolean) => {
        vi.useFakeTimers()
        vi.stubGlobal('matchMedia', (query: string) => ({
          matches: reduce && query.includes('prefers-reduced-motion'),
        }))
      }
      const panel = () => document.querySelector('[data-panel]') as HTMLElement

      it('slides the options out to the right, then the email view in from the right', () => {
        stubMotion(false)
        render(<LoginPage authenticate={accept} />)
        expect(panel().dataset.panel).toBe('options')
        expect(panel().dataset.motion).toBe('rest')

        fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
        // The old panel is still on screen while it leaves.
        expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
        expect(panel().dataset.motion).toBe('leave')

        act(() => {
          vi.runAllTimers()
        })
        expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
        expect(panel().dataset.panel).toBe('email')
        expect(panel().dataset.motion).toBe('enter')
      })

      it('slides the same way when going back', () => {
        stubMotion(false)
        render(<LoginPage authenticate={accept} />)
        fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
        act(() => {
          vi.runAllTimers()
        })

        fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
        expect(panel().dataset.motion).toBe('leave')
        act(() => {
          vi.runAllTimers()
        })
        expect(screen.getByRole('heading', { level: 1, name: 'Acceso del equipo' })).toBeTruthy()
        expect(panel().dataset.motion).toBe('enter')
      })

      it('ignores a second press while the panel is leaving', () => {
        stubMotion(false)
        render(<LoginPage authenticate={accept} />)
        const open = screen.getByRole('button', { name: 'Continuar con correo' })

        fireEvent.click(open)
        fireEvent.click(open)
        act(() => {
          vi.runAllTimers()
        })

        expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
      })

      it('changes view at once when the visitor prefers reduced motion', () => {
        stubMotion(true)
        render(<LoginPage authenticate={accept} />)

        fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))

        expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeTruthy()
        expect(panel().dataset.motion).toBe('rest')
      })
    })

    it('does not reload the page when the form is submitted', () => {
      openEmailView()

      const email = screen.getByLabelText('Correo electrónico') as HTMLInputElement
      fireEvent.change(email, { target: { value: 'ana@praza.es' } })
      const notPrevented = fireEvent.submit(email.closest('form') as HTMLFormElement)

      expect(notPrevented).toBe(false)
      expect(email.value).toBe('ana@praza.es')
    })
  })
})
