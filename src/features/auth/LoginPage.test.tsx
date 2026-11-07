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
  localStorage.clear()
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

  describe('theme preference', () => {
    type ChangeListener = (event: { matches: boolean }) => void

    /** Whether a media query matches when the system scheme is dark or light. */
    const matchesFor = (query: string, dark: boolean) => {
      if (query.includes('prefers-color-scheme: dark')) return dark
      if (query.includes('prefers-color-scheme: light')) return !dark
      return false
    }

    /**
     * Stubs matchMedia with a system colour scheme the test can switch while it runs. Each
     * query keeps its own change listeners, so a switch fires only the listeners that the
     * browser would fire for that query.
     */
    const stubSystem = (dark: boolean) => {
      let current = dark
      const listeners = new Map<string, ChangeListener[]>()
      vi.stubGlobal('matchMedia', (query: string) => {
        const registered = listeners.get(query) ?? []
        listeners.set(query, registered)
        return {
          matches: matchesFor(query, current),
          media: query,
          addEventListener: vi.fn((type: string, listener: ChangeListener) => {
            if (type === 'change') registered.push(listener)
          }),
          removeEventListener: vi.fn(),
        }
      })

      return {
        switchSystemTo(next: boolean) {
          current = next
          act(() => {
            for (const [query, registered] of listeners) {
              for (const listener of registered) listener({ matches: matchesFor(query, next) })
            }
          })
        },
      }
    }

    it('starts night and labels the toggle "Activar modo día" when the system is dark', () => {
      stubSystem(true)
      render(<LoginPage authenticate={accept} />)

      expect(document.documentElement.dataset.theme).toBe('night')
      expect(screen.getByRole('button', { name: 'Activar modo día' })).toBeTruthy()
    })

    it('marks <html> night on mount for a dark system, and clears the mark for a light one', () => {
      stubSystem(true)
      render(<LoginPage authenticate={accept} />)
      expect(document.documentElement.dataset.theme).toBe('night')
      cleanup()

      // The night mark is set first, so the check sees the component clear it, not just absent.
      document.documentElement.dataset.theme = 'night'
      stubSystem(false)
      render(<LoginPage authenticate={accept} />)

      expect(document.documentElement.dataset.theme).toBeUndefined()
    })

    it('saves "day" or "night" to localStorage when the toggle is pressed', () => {
      stubSystem(false)
      render(<LoginPage authenticate={accept} />)

      fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
      expect(localStorage.getItem('praza-theme')).toBe('night')

      fireEvent.click(screen.getByRole('button', { name: 'Activar modo día' }))
      expect(localStorage.getItem('praza-theme')).toBe('day')
    })

    it('follows a system change while no choice is saved', () => {
      const system = stubSystem(false)
      // main.tsx installs this once for the whole app; the test installs it the same way.
      followSystemTheme(applyTheme)
      render(<LoginPage authenticate={accept} />)

      system.switchSystemTo(true)
      expect(document.documentElement.dataset.theme).toBe('night')
      expect(screen.getByRole('button', { name: 'Activar modo día' })).toBeTruthy()

      system.switchSystemTo(false)
      expect(document.documentElement.dataset.theme).toBeUndefined()
    })

    it('keeps following the system after the login page unmounts', () => {
      const system = stubSystem(false)
      followSystemTheme(applyTheme)
      const { unmount } = render(<LoginPage authenticate={accept} />)

      unmount()
      system.switchSystemTo(true)

      expect(document.documentElement.dataset.theme).toBe('night')
    })

    it('ignores a system change once a choice is saved', () => {
      const system = stubSystem(true)
      render(<LoginPage authenticate={accept} />)
      fireEvent.click(screen.getByRole('button', { name: 'Activar modo día' }))

      system.switchSystemTo(false)
      system.switchSystemTo(true)

      expect(document.documentElement.dataset.theme).toBeUndefined()
      expect(localStorage.getItem('praza-theme')).toBe('day')
    })

    it('shows a theme applied from outside the component in the toggle label, without a click', () => {
      stubSystem(false)
      render(<LoginPage authenticate={accept} />)

      act(() => applyTheme('night'))

      expect(screen.getByRole('button', { name: 'Activar modo día' })).toBeTruthy()
    })

    describe('presses whose reveal runs later', () => {
      afterEach(() => {
        Reflect.deleteProperty(document, 'startViewTransition')
      })

      it('computes each press from the theme when its reveal runs, so two presses end where they started', () => {
        stubSystem(false)
        const updates: (() => void)[] = []
        Object.assign(document, {
          startViewTransition: (update: () => void) => {
            updates.push(update)
            return { ready: new Promise<void>(() => {}) }
          },
        })
        render(<LoginPage authenticate={accept} />)

        fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
        fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
        act(() => {
          for (const update of updates) update()
        })

        expect(updates).toHaveLength(2)
        expect(localStorage.getItem('praza-theme')).toBe('day')
        expect(document.documentElement.dataset.theme).toBeUndefined()
      })
    })

    it('does not crash when matchMedia has no addEventListener', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: false }))

      expect(() => render(<LoginPage authenticate={accept} />)).not.toThrow()
      fireEvent.click(screen.getByRole('button', { name: 'Activar modo noche' }))
      expect(document.documentElement.dataset.theme).toBe('night')
    })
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
      }
      const panel = () => document.querySelector('[data-panel]') as HTMLElement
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
      const passwordField = () => screen.getByLabelText('Contraseña') as HTMLInputElement
      const emailField = () => screen.getByLabelText('Correo electrónico') as HTMLInputElement
      const submitForm = () => fireEvent.submit(emailField().closest('form') as HTMLElement)
      const fillForm = (password = 'una-clave-larga-1') => {
        fireEvent.change(emailField(), { target: { value: 'ana@praza.es' } })
        fireEvent.change(passwordField(), { target: { value: password } })
      }
      // Opens the password form, fills it and submits it. The API answer is flushed.
      const signIn = async (
        onSignedIn?: () => void,
        settleMs = 0,
        authenticate: Authenticate = accept,
      ) => {
        render(<LoginPage authenticate={authenticate} onSignedIn={onSignedIn} />)
        fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
        await flush(settleMs)
        fillForm()
        submitForm()
        await flush()
      }
      const refuse = (message = 'No pudimos iniciar sesión.', invalidInput = false) =>
        vi.fn<Authenticate>(() =>
          Promise.resolve(
            invalidInput ? { ok: false, message, invalidInput } : { ok: false, message },
          ),
        )

      describe('while the API answers', () => {
        it('asks the API with the email and the password that were typed', async () => {
          reducedMotion()
          const authenticate = vi.fn(accept)
          await signIn(undefined, 0, authenticate)

          expect(authenticate).toHaveBeenCalledTimes(1)
          expect(authenticate).toHaveBeenCalledWith('ana@praza.es', 'una-clave-larga-1')
        })

        it('keeps the form on screen, busy, until the API has answered', async () => {
          allowMotion()
          const request = deferred()
          await signIn(undefined, 240, () => request.promise)
          await flush(60_000)

          expect(panel().dataset.panel).toBe('email')
          expect(panel().dataset.motion).not.toBe('leave')
          const button = screen.getByRole('button', { name: 'Iniciando sesión...' })
          expect((button as HTMLButtonElement).disabled).toBe(true)
          expect(button.getAttribute('aria-busy')).toBe('true')
          expect(document.querySelector('[data-lock]')).toBeNull()
        })

        it.each([
          ['Volver', 'options'],
          ['Enviarme un enlace mágico', 'magic'],
        ])('drops the answer when the visitor leaves with "%s"', async (name, expected) => {
          reducedMotion()
          const request = deferred()
          await signIn(undefined, 0, () => request.promise)

          fireEvent.click(screen.getByRole('button', { name }))
          request.settle({ ok: true })
          await flush(LOCK_MS)

          expect(panel().dataset.panel).toBe(expected)
          expect(document.querySelector('[data-lock]')).toBeNull()
        })

        it('sends a second submit nowhere while the first is waiting', async () => {
          reducedMotion()
          const request = deferred()
          const authenticate = vi.fn(() => request.promise)
          await signIn(undefined, 0, authenticate)

          submitForm()
          submitForm()
          await flush()

          expect(authenticate).toHaveBeenCalledTimes(1)
        })
      })

      describe('when the API accepts', () => {
        it('shows the lock view', async () => {
          reducedMotion()
          await signIn()

          expect(panel().dataset.panel).toBe('lock')
          expect(screen.getByRole('heading', { level: 1, name: 'Iniciando sesión' })).toBeTruthy()
          expect(document.querySelector('[data-lock]')).not.toBeNull()
          expect(screen.queryByRole('button', { name: 'Volver' })).toBeNull()
          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('slides from the form to the lock when motion is allowed', async () => {
          allowMotion()
          await signIn(undefined, 240)

          expect(panel().dataset.motion).toBe('leave')
          await flush(240)

          expect(panel().dataset.panel).toBe('lock')
          expect(panel().dataset.motion).toBe('enter')
        })

        it('lets the opening shackle draw outside the icon box', async () => {
          reducedMotion()
          await signIn()

          // The shackle lifts above the 24-unit frame; a clipped svg would cut it.
          expect(
            document.querySelector('[data-lock]')?.classList.contains('overflow-visible'),
          ).toBe(true)
        })

        it('moves on to the spinner once the lock has opened', async () => {
          reducedMotion()
          await signIn()

          await flush(LOCK_MS - 1)
          expect(panel().dataset.panel).toBe('lock')
          await flush(1)

          expect(panel().dataset.panel).toBe('loading')
          expect(screen.getByRole('status').textContent).toContain('Entrando...')
          expect(document.querySelector('[data-spinner]')).not.toBeNull()
        })

        it('signs the visitor in once the spinner has run, and only once', async () => {
          reducedMotion()
          const onSignedIn = vi.fn()
          await signIn(onSignedIn)

          await flush(LOCK_MS)
          await flush(LOADING_MS - 1)
          expect(onSignedIn).not.toHaveBeenCalled()
          await flush(1)
          await flush(LOADING_MS)

          expect(onSignedIn).toHaveBeenCalledTimes(1)
        })

        it('slides between the lock and the spinner when motion is allowed', async () => {
          allowMotion()
          await signIn(undefined, 240)
          await flush(240)
          expect(panel().dataset.panel).toBe('lock')

          await flush(LOCK_MS)
          expect(panel().dataset.motion).toBe('leave')
          await flush(240)

          expect(panel().dataset.panel).toBe('loading')
          expect(panel().dataset.motion).toBe('enter')
        })

        it('stops the sequence when the page is left', async () => {
          reducedMotion()
          const onSignedIn = vi.fn()
          await signIn(onSignedIn)
          cleanup()

          await flush(LOCK_MS + LOADING_MS + 1000)

          expect(onSignedIn).not.toHaveBeenCalled()
        })

        it('ignores an answer that arrives after the page was left', async () => {
          reducedMotion()
          const request = deferred()
          const onSignedIn = vi.fn()
          await signIn(onSignedIn, 0, () => request.promise)
          cleanup()

          request.settle({ ok: true })
          await flush(LOCK_MS)
          await flush(LOADING_MS)

          expect(onSignedIn).not.toHaveBeenCalled()
        })
      })

      describe('when the API refuses', () => {
        it('shows a toast and does not swap the view, with or without motion', async () => {
          allowMotion()
          render(<LoginPage authenticate={refuse('Correo o contraseña incorrectos.')} />)
          fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
          await flush(240)
          const motionBefore = panel().dataset.motion
          fillForm()
          submitForm()
          await flush()

          expect(panel().dataset.panel).toBe('email')
          expect(panel().dataset.motion).toBe(motionBefore)
          expect(panel().dataset.motion).not.toBe('leave')
          const toast = screen.getByRole('alert')
          expect(toast.textContent).toContain('Correo o contraseña incorrectos.')
          expect(document.querySelector('[data-lock]')).toBeNull()
          expect(emailField()).toBeTruthy()
        })

        it('keeps the email, empties the password and puts the cursor back in it', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse())

          expect(emailField().value).toBe('ana@praza.es')
          expect(passwordField().value).toBe('')
          expect(document.activeElement).toBe(passwordField())
          expect(
            (screen.getByRole('button', { name: 'Iniciar sesión' }) as HTMLButtonElement).disabled,
          ).toBe(false)
        })

        it('lets the visitor try again, and goes on when the second try is accepted', async () => {
          reducedMotion()
          const authenticate = vi
            .fn<Authenticate>()
            .mockResolvedValueOnce({ ok: false, message: 'No pudimos iniciar sesión.' })
            .mockResolvedValueOnce({ ok: true })
          await signIn(undefined, 0, authenticate)
          fillForm('otra-clave-larga-2')
          submitForm()
          await flush()

          expect(authenticate).toHaveBeenLastCalledWith('ana@praza.es', 'otra-clave-larga-2')
          expect(panel().dataset.panel).toBe('lock')
          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('replaces the toast when a second refusal comes in', async () => {
          reducedMotion()
          const authenticate = vi
            .fn<Authenticate>()
            .mockResolvedValueOnce({ ok: false, message: 'Primero.' })
            .mockResolvedValueOnce({ ok: false, message: 'Segundo.' })
          await signIn(undefined, 0, authenticate)
          fillForm()
          submitForm()
          await flush()

          expect(screen.getAllByRole('alert')).toHaveLength(1)
          expect(screen.getByRole('alert').textContent).toContain('Segundo.')
        })

        it('treats a request that throws as an unavailable service', async () => {
          reducedMotion()
          await signIn(undefined, 0, () => Promise.reject(new Error('boom')))

          expect(panel().dataset.panel).toBe('email')
          expect(screen.getByRole('alert').textContent).toContain(UNAVAILABLE_MESSAGE)
        })

        it('outlines both fields in red when the typed data is what was refused', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse('Correo o contraseña incorrectos.', true))

          for (const field of [emailField(), passwordField()]) {
            expect(field.getAttribute('aria-invalid')).toBe('true')
            expect(field.className).toContain('border-vino')
            expect(field.className).toContain('focus-visible:outline-vino')
          }
        })

        it('leaves the fields alone when the refusal is not about the typed data', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse('Demasiados intentos.', false))

          for (const field of [emailField(), passwordField()]) {
            expect(field.getAttribute('aria-invalid')).toBeNull()
            expect(field.className).not.toContain('border-vino')
          }
        })

        it('keeps the red until the visitor tries again, even while they type', async () => {
          reducedMotion()
          const request = deferred()
          const authenticate = vi
            .fn<Authenticate>()
            .mockResolvedValueOnce({ ok: false, message: 'No.', invalidInput: true })
            .mockReturnValueOnce(request.promise)
          await signIn(undefined, 0, authenticate)

          fireEvent.change(passwordField(), { target: { value: 'otra-clave-larga-2' } })
          expect(passwordField().getAttribute('aria-invalid')).toBe('true')
          expect(emailField().getAttribute('aria-invalid')).toBe('true')

          submitForm()
          await flush()

          expect(passwordField().getAttribute('aria-invalid')).toBeNull()
          expect(emailField().getAttribute('aria-invalid')).toBeNull()
        })

        it('paints the red again when the second try is refused too', async () => {
          reducedMotion()
          const authenticate = vi
            .fn<Authenticate>()
            .mockResolvedValue({ ok: false, message: 'No.', invalidInput: true })
          await signIn(undefined, 0, authenticate)
          fillForm()
          submitForm()
          await flush()

          expect(passwordField().getAttribute('aria-invalid')).toBe('true')
          expect(emailField().getAttribute('aria-invalid')).toBe('true')
        })

        it('never signs the visitor in', async () => {
          reducedMotion()
          const onSignedIn = vi.fn()
          await signIn(onSignedIn, 0, refuse())

          await flush(LOCK_MS + LOADING_MS + 1000)

          expect(onSignedIn).not.toHaveBeenCalled()
          expect(panel().dataset.panel).toBe('email')
        })
      })

      describe('the toast', () => {
        it('closes by itself after a few seconds', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse())

          await flush(TOAST_MS - 1)
          expect(screen.getByRole('alert')).toBeTruthy()
          await flush(1)

          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('leaves with an animation before it is removed, when motion is allowed', async () => {
          allowMotion()
          render(<LoginPage authenticate={refuse()} />)
          fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
          await flush(240)
          fillForm()
          submitForm()
          await flush()
          expect(screen.getByRole('alert').hasAttribute('data-leaving')).toBe(false)

          await flush(TOAST_MS)
          expect(screen.getByRole('alert').hasAttribute('data-leaving')).toBe(true)
          await flush(TOAST_EXIT_MS - 1)
          expect(screen.getByRole('alert')).toBeTruthy()
          await flush(1)

          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('leaves with an animation when it is closed by hand too', async () => {
          allowMotion()
          render(<LoginPage authenticate={refuse()} />)
          fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
          await flush(240)
          fillForm()
          submitForm()
          await flush()

          fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
          expect(screen.getByRole('alert').hasAttribute('data-leaving')).toBe(true)
          await flush(TOAST_EXIT_MS)

          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('ignores a second press on the close button while it is leaving', async () => {
          allowMotion()
          render(<LoginPage authenticate={refuse()} />)
          fireEvent.click(screen.getByRole('button', { name: 'Continuar con correo' }))
          await flush(240)
          fillForm()
          submitForm()
          await flush()

          const close = screen.getByRole('button', { name: 'Cerrar aviso' })
          fireEvent.click(close)
          await flush(TOAST_EXIT_MS / 2)
          fireEvent.click(close)
          await flush(TOAST_EXIT_MS / 2)

          expect(screen.queryByRole('alert')).toBeNull()
          expect(vi.getTimerCount()).toBe(0)
        })

        it('is gone at once, with no exit, when the visitor prefers reduced motion', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse())

          await flush(TOAST_MS)

          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('closes when the visitor presses its close button', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse())

          fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('starts its countdown again for each new refusal', async () => {
          reducedMotion()
          const authenticate = refuse()
          await signIn(undefined, 0, authenticate)
          await flush(TOAST_MS - 1000)
          fillForm()
          submitForm()
          await flush()

          await flush(TOAST_MS - 1)
          expect(screen.getByRole('alert')).toBeTruthy()
          await flush(1)
          expect(screen.queryByRole('alert')).toBeNull()
        })

        it('goes away with the page, leaving no timer behind', async () => {
          reducedMotion()
          await signIn(undefined, 0, refuse())
          cleanup()

          expect(vi.getTimerCount()).toBe(0)
        })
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
