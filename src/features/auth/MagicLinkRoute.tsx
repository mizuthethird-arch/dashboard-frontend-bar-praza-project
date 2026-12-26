import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { goSignedIn } from './sign-in-transition'
import { UNAVAILABLE_MESSAGE } from './api'
import { fetchSessionCheck } from './auth-sync'
import { announceLogin } from './auth-sync'
import { PRIMARY_BUTTON } from './controls'
import { homeFor, isIosBrowser } from './magic-route'
import {
  NO_ACCESS_MESSAGE,
  RATE_LIMIT_LINK_MESSAGE,
  SERVER_ERROR_MESSAGE,
  verifyMagicLink,
  type MagicVerifyOutcome,
} from './magic-link'
import { readSession } from './session'
import { startUse } from '../../shared/last-use'
import { LOGIN_ROUTE, SECOND_FACTOR_ROUTE } from './routes'

const IOS_BROWSER_MESSAGE =
  'Sesión iniciada en el navegador. Si usas la app instalada, introduce el código del email.'
const OTHER_TAB_MESSAGE = 'Sesión iniciada. Ya puedes cerrar esta pestaña.'

type Shown =
  | 'verifying'
  | 'done'
  | 'ios'
  | 'invalid'
  | 'expired'
  | 'no-access'
  | 'unavailable'
  | 'rate-limited'
  | 'server'

const FIXED_MESSAGES: Record<
  Exclude<Shown, 'verifying' | 'done' | 'ios'>,
  { title: string; action: string }
> = {
  invalid: { title: 'Enlace no válido.', action: 'Volver al inicio de sesión' },
  expired: { title: 'Este enlace ha caducado o ya se usó.', action: 'Pedir un enlace nuevo' },
  'no-access': { title: NO_ACCESS_MESSAGE, action: 'Volver al inicio de sesión' },
  unavailable: { title: UNAVAILABLE_MESSAGE, action: 'Volver al inicio de sesión' },
  'rate-limited': { title: RATE_LIMIT_LINK_MESSAGE, action: 'Volver al inicio de sesión' },
  server: { title: SERVER_ERROR_MESSAGE, action: 'Volver al inicio de sesión' },
}

// Checks the link, then lands the visitor on their home. The session is the API's cookies,
// so a reload asks /me again and keeps the visitor in. When another tab is waiting for this
// sign-in, that tab takes the visitor on and this one only says the session is open.
export function MagicLinkRoute() {
  const { token } = useLoaderData<{ token: string | null }>()
  const navigate = useNavigate()
  const [shown, setShown] = useState<Shown>(token ? 'verifying' : 'invalid')
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true

    const goHome = () => goSignedIn(navigate, homeFor())
    const settle = async (outcome: MagicVerifyOutcome) => {
      if (!outcome.ok) {
        if (outcome.kind === 'network') {
          // The request may have gone through: /me says whether the sign-in took. It may also be
          // an older session, so this alone does not start the time of use.
          const session = await readSession()
          if (session) return goHome()
          return setShown('unavailable')
        }
        if (outcome.kind === 'second-factor') {
          return navigate(SECOND_FACTOR_ROUTE, { replace: true })
        }
        if (outcome.kind === 'invalid') return setShown('invalid')
        if (outcome.kind === 'expired') return setShown('expired')
        if (outcome.kind === 'no-access') return setShown('no-access')
        if (outcome.kind === 'rate-limited') return setShown('rate-limited')
        return setShown('server')
      }
      startUse()
      if (isIosBrowser()) return setShown('ios')
      const acknowledged = await announceLogin()
      if (acknowledged && (await fetchSessionCheck()).kind === 'in') return setShown('done')
      goHome()
    }
    void verifyMagicLink(token).then(settle)
  }, [token, navigate])

  if (shown === 'verifying') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-paper px-4 font-body text-ink">
        <p role="status" className="[font:var(--text-heading)]">
          Entrando…
        </p>
      </main>
    )
  }

  if (shown === 'done' || shown === 'ios') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
        <h1 tabIndex={-1} className="text-center [font:var(--text-heading)] outline-none">
          {shown === 'done' ? OTHER_TAB_MESSAGE : IOS_BROWSER_MESSAGE}
        </h1>
      </main>
    )
  }

  const message = FIXED_MESSAGES[shown]
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
      <h1 tabIndex={-1} className="text-center [font:var(--text-heading)] outline-none">
        {message.title}
      </h1>
      <div className="w-full max-w-[var(--form-max-width)]">
        <button
          type="button"
          className={PRIMARY_BUTTON}
          onClick={() => navigate(LOGIN_ROUTE, { replace: true })}
        >
          {message.action}
        </button>
      </div>
    </main>
  )
}
