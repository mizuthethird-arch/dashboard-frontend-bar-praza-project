import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { RATE_LIMIT_MESSAGE, UNAVAILABLE_MESSAGE } from './api'
import { announceAuthEvent, dropHeldMove } from './auth-sync'
import {
  GOOGLE_FAILED_MESSAGE,
  finishGoogleSignIn,
  takeAttempt,
  type CallbackParams,
  type GoogleFailure,
  type GoogleOutcome,
} from './google-callback'
import { googleSettings } from './google-config'
import { goToGoogle } from './google-sign-in'
import { GoogleCancelled, GoogleFailed, GoogleNoAccess, GoogleReturning } from './GoogleScreens'
import { homeFor } from './magic-route'
import { LOGIN_ROUTE, SECOND_FACTOR_ROUTE } from './routes'
import { goSignedIn } from './sign-in-transition'

const FAILURE_COPY: Record<
  Exclude<GoogleFailure, 'cancelled' | 'no-access'>,
  { title: string; action: string }
> = {
  failed: { title: GOOGLE_FAILED_MESSAGE, action: 'Inténtalo de nuevo' },
  unavailable: { title: UNAVAILABLE_MESSAGE, action: 'Volver al inicio de sesión' },
  'rate-limited': { title: RATE_LIMIT_MESSAGE, action: 'Volver al inicio de sesión' },
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
      {children}
    </main>
  )
}

// Google sends the visitor back here. The attempt is checked and the code exchanged once; a
// finished sign-in goes to the same home as the password login.
export function GoogleCallbackRoute() {
  const { params } = useLoaderData<{ params: CallbackParams }>()
  const navigate = useNavigate()
  const [failure, setFailure] = useState<GoogleFailure | null>(null)
  const started = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const settle = (outcome: GoogleOutcome) => {
      if (!outcome.ok) {
        if (outcome.kind === 'second-factor') {
          return navigate(SECOND_FACTOR_ROUTE, { replace: true })
        }
        setFailure(outcome.kind)
        return
      }
      dropHeldMove()
      announceAuthEvent('login')
      goSignedIn(navigate, homeFor())
    }
    void finishGoogleSignIn(params, takeAttempt()).then(settle)
  }, [params, navigate])

  /** Focus moves before the screen paints, so the failure heading is never shown without it. */
  useLayoutEffect(() => {
    if (failure !== null) headingRef.current?.focus()
  }, [failure])

  // A new Google sign-in from this page; without Google settings the login page takes over.
  const retryGoogle = async () => {
    const google = googleSettings()
    const leaving =
      google !== null &&
      (await goToGoogle(google, window.location.origin, (url) => window.location.assign(url)))
    if (!leaving) navigate(LOGIN_ROUTE, { replace: true })
  }

  if (failure === null) {
    return (
      <Frame>
        <GoogleReturning headingRef={headingRef} />
      </Frame>
    )
  }
  if (failure === 'cancelled') {
    return (
      <Frame>
        <GoogleCancelled
          headingRef={headingRef}
          onRetry={() => void retryGoogle()}
          onOptions={() => navigate(LOGIN_ROUTE, { replace: true })}
        />
      </Frame>
    )
  }
  if (failure === 'no-access') {
    return (
      <Frame>
        <GoogleNoAccess
          headingRef={headingRef}
          onRetry={() => void retryGoogle()}
          onEmail={() => navigate(LOGIN_ROUTE, { replace: true, state: { start: 'email' } })}
        />
      </Frame>
    )
  }

  const copy = FAILURE_COPY[failure]
  return (
    <Frame>
      <GoogleFailed
        headingRef={headingRef}
        title={copy.title}
        action={copy.action}
        onAction={() => navigate(LOGIN_ROUTE, { replace: true })}
      />
    </Frame>
  )
}
