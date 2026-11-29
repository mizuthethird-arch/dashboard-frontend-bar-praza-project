import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { RATE_LIMIT_MESSAGE, UNAVAILABLE_MESSAGE } from './api'
import { announceAuthEvent, dropHeldMove } from './auth-sync'
import { PRIMARY_BUTTON } from './controls'
import {
  GOOGLE_FAILED_MESSAGE,
  GOOGLE_NO_ACCESS_MESSAGE,
  finishGoogleSignIn,
  takeAttempt,
  type CallbackParams,
  type GoogleFailure,
  type GoogleOutcome,
} from './google-callback'
import { homeFor } from './magic-route'
import { LOGIN_ROUTE } from './routes'
import { goSignedIn } from './sign-in-transition'

const FAILURE_COPY: Record<GoogleFailure, { title: string; action: string }> = {
  'no-access': { title: GOOGLE_NO_ACCESS_MESSAGE, action: 'Volver al inicio de sesión' },
  failed: { title: GOOGLE_FAILED_MESSAGE, action: 'Inténtalo de nuevo' },
  unavailable: { title: UNAVAILABLE_MESSAGE, action: 'Volver al inicio de sesión' },
  'rate-limited': { title: RATE_LIMIT_MESSAGE, action: 'Volver al inicio de sesión' },
}

// Google sends the visitor back here. The attempt is checked and the code exchanged once; a
// finished sign-in goes to the same home as the password login.
export function GoogleCallbackRoute() {
  const { params } = useLoaderData<{ params: CallbackParams }>()
  const navigate = useNavigate()
  const [failure, setFailure] = useState<GoogleFailure | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const settle = (outcome: GoogleOutcome) => {
      if (!outcome.ok) {
        setFailure(outcome.kind)
        return
      }
      dropHeldMove()
      announceAuthEvent('login')
      goSignedIn(navigate, homeFor(outcome.session.staff.role))
    }
    void finishGoogleSignIn(params, takeAttempt()).then(settle)
  }, [params, navigate])

  if (failure === null) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-paper px-4 font-body text-ink">
        <p role="status" className="[font:var(--text-heading)]">
          Entrando…
        </p>
      </main>
    )
  }

  const copy = FAILURE_COPY[failure]
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
      <h1 tabIndex={-1} className="text-center [font:var(--text-heading)] outline-none">
        {copy.title}
      </h1>
      <button
        type="button"
        className={PRIMARY_BUTTON}
        onClick={() => navigate(LOGIN_ROUTE, { replace: true })}
      >
        {copy.action}
      </button>
    </main>
  )
}
