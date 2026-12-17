import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { UNAVAILABLE_MESSAGE } from './api'
import { announceAuthEvent } from './auth-sync'
import { PRIMARY_BUTTON, TEXT_ACTION } from './controls'
import { NO_ACCESS_MESSAGE, SERVER_ERROR_MESSAGE } from './magic-link'
import { RESET_RATE_LIMIT_MESSAGE, resetPassword, RESET_MIN_LENGTH } from './password-reset'
import { LOGIN_ROUTE } from './routes'
import { ArrowLeftIcon } from './LoginIcons'
import { TextField } from './TextField'
import { AuthShell, Toast } from './AuthShell'

// How long the success screen stays before the visitor is sent to the sign-in.
export const RESET_SUCCESS_MS = 2500

const SHORT_MESSAGE = `La contraseña debe tener al menos ${RESET_MIN_LENGTH} caracteres.`
const MISMATCH_MESSAGE = 'Las contraseñas no coinciden.'
const GENERIC_REASON = 'La contraseña no es válida.'

// The reasons the API gives for a weak password are codes; each has a fixed sentence. A code
// not listed here gets the generic sentence, never the server's own text.
const REASON_MESSAGES: Record<string, string> = {
  too_short: SHORT_MESSAGE,
  no_digit: 'Incluye al menos un número.',
  no_letter: 'Incluye al menos una letra.',
}

type Screen = 'form' | 'success' | 'expired' | 'invalid' | 'no-access'

// Sets a new password from a reset link. The token comes from the fragment (cleaned by the
// loader) and is kept in memory only; the password is not kept once the request is made.
export function ResetRoute() {
  const { token } = useLoaderData<{ token: string | null }>()
  const navigate = useNavigate()
  const [screen, setScreen] = useState<Screen>(token ? 'form' : 'invalid')
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<{ password?: string; repeat?: string }>({})
  const [reasons, setReasons] = useState<string[]>([])
  const [toast, setToast] = useState<{ id: number; message: string }>()
  const toastSeq = useRef(0)
  const inFlight = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const showToast = (message: string) => setToast({ id: ++toastSeq.current, message })

  // After a reset the sessions are gone: the visitor is sent to the sign-in, which skips the PIN.
  useEffect(() => {
    if (screen !== 'success') return
    const timer = setTimeout(
      () => navigate(LOGIN_ROUTE, { replace: true, state: { passwordReset: true } }),
      RESET_SUCCESS_MS,
    )
    return () => clearTimeout(timer)
  }, [screen, navigate])

  useEffect(() => {
    headingRef.current?.focus()
  }, [screen])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // The form is drawn only when the address had a token, so the token is there here.
    if (inFlight.current) return
    const form = event.currentTarget
    const password = (form.elements.namedItem('password') as HTMLInputElement).value
    const repeat = (form.elements.namedItem('repeat') as HTMLInputElement).value

    const next: { password?: string; repeat?: string } = {}
    if (password.length < RESET_MIN_LENGTH) next.password = SHORT_MESSAGE
    else if (password !== repeat) next.repeat = MISMATCH_MESSAGE
    setErrors(next)
    setReasons([])
    if (next.password || next.repeat) return

    inFlight.current = true
    setPending(true)
    const outcome = await resetPassword(token as string, password)
    inFlight.current = false
    setPending(false)

    if (outcome.ok) {
      announceAuthEvent('password-reset')
      formRef.current?.reset()
      return setScreen('success')
    }
    if (outcome.kind === 'weak') {
      return setReasons(
        outcome.reasons.map((code) =>
          Object.hasOwn(REASON_MESSAGES, code) ? REASON_MESSAGES[code] : GENERIC_REASON,
        ),
      )
    }
    if (outcome.kind === 'invalid') return setScreen('invalid')
    if (outcome.kind === 'expired') return setScreen('expired')
    if (outcome.kind === 'no-access') return setScreen('no-access')
    if (outcome.kind === 'rate-limited') return showToast(RESET_RATE_LIMIT_MESSAGE)
    if (outcome.kind === 'server') return showToast(SERVER_ERROR_MESSAGE)
    showToast(UNAVAILABLE_MESSAGE)
  }

  return (
    <AuthShell hideToggle={false}>
      <div className="flex flex-col gap-6">
        {screen === 'form' && (
          <>
            <button
              type="button"
              onClick={() => navigate(LOGIN_ROUTE, { replace: true })}
              className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
            >
              <ArrowLeftIcon />
              Volver
            </button>
            <div className="flex flex-col gap-2">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="[font:var(--text-heading)] outline-none"
              >
                Nueva contraseña
              </h1>
              <p className="[font:var(--text-body)] text-ink-muted">
                Elige una contraseña nueva de al menos {RESET_MIN_LENGTH} caracteres.
              </p>
            </div>
            <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
              <TextField
                id="reset-password"
                name="password"
                type="password"
                autoComplete="new-password"
                placeholder="Tu nueva contraseña"
                label="Nueva contraseña"
                maxLength={128}
                revealable
                error={errors.password}
                invalid={Boolean(errors.password) || reasons.length > 0}
                onEdit={() => {
                  setErrors((current) => ({ ...current, password: undefined }))
                  setReasons([])
                }}
              />
              {reasons.length > 0 && (
                <ul className="-mt-2 flex flex-col gap-1 [font:var(--text-small)] text-vino">
                  {reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
              <TextField
                id="reset-repeat"
                name="repeat"
                type="password"
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                label="Repite la contraseña"
                maxLength={128}
                revealable
                error={errors.repeat}
                invalid={Boolean(errors.repeat)}
                onEdit={() => setErrors((current) => ({ ...current, repeat: undefined }))}
              />
              <button
                type="submit"
                disabled={pending}
                className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
              >
                Guardar contraseña
              </button>
            </form>
          </>
        )}

        {screen === 'success' && (
          <>
            <div className="flex flex-col gap-2">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="[font:var(--text-heading)] outline-none"
              >
                Contraseña cambiada
              </h1>
              <p className="[font:var(--text-body)] text-ink-muted">
                Ya puedes entrar con tu nueva contraseña. Las sesiones anteriores se han cerrado.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                navigate(LOGIN_ROUTE, { replace: true, state: { passwordReset: true } })
              }
              className={PRIMARY_BUTTON}
            >
              Ir al inicio de sesión
            </button>
          </>
        )}

        {(screen === 'expired' || screen === 'invalid' || screen === 'no-access') && (
          <>
            <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
              {screen === 'expired'
                ? 'Este enlace ha caducado o ya se usó.'
                : screen === 'invalid'
                  ? 'Enlace no válido.'
                  : NO_ACCESS_MESSAGE}
            </h1>
            <button
              type="button"
              onClick={() =>
                screen === 'expired'
                  ? navigate(LOGIN_ROUTE, { replace: true, state: { start: 'reset' } })
                  : navigate(LOGIN_ROUTE, { replace: true })
              }
              className={PRIMARY_BUTTON}
            >
              {screen === 'expired' ? 'Pedir un enlace nuevo' : 'Volver al inicio de sesión'}
            </button>
          </>
        )}
      </div>
      {toast && (
        <Toast key={toast.id} message={toast.message} onClosed={() => setToast(undefined)} />
      )}
    </AuthShell>
  )
}
