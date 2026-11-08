import { useEffect, useRef, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import { UNAVAILABLE_MESSAGE } from './api'
import { PRIMARY_BUTTON } from './controls'
import { homeFor } from './magic-route'
import { verifyMagicLink, type MagicVerifyOutcome } from './magic-link'
import { LOGIN_ROUTE } from './routes'

type Shown = 'verifying' | 'invalid' | 'expired' | 'no-access' | 'unavailable'

const FIXED_MESSAGES: Record<Exclude<Shown, 'verifying'>, { title: string; action: string }> = {
  invalid: { title: 'Enlace no válido.', action: 'Volver al inicio de sesión' },
  expired: { title: 'Este enlace ha caducado o ya se usó.', action: 'Pedir un enlace nuevo' },
  'no-access': {
    title: 'Esta cuenta no tiene acceso al panel',
    action: 'Volver al inicio de sesión',
  },
  unavailable: { title: UNAVAILABLE_MESSAGE, action: 'Volver al inicio de sesión' },
}

// Checks the link, then lands the visitor on their home. The session is the API's cookies,
// so a reload asks /me again and keeps the visitor in.
export function MagicLinkRoute() {
  const { token } = useLoaderData<{ token: string | null }>()
  const navigate = useNavigate()
  const [shown, setShown] = useState<Shown>(token ? 'verifying' : 'invalid')
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    const settle = (outcome: MagicVerifyOutcome) => {
      if (!outcome.ok) return setShown(outcome.kind)
      const home = homeFor(outcome.session.staff.role)
      if (home) return navigate(home, { replace: true })
      setShown('no-access')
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

  const message = FIXED_MESSAGES[shown]
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
      <h1 tabIndex={-1} className="text-center [font:var(--text-heading)] outline-none">
        {message.title}
      </h1>
      <button
        type="button"
        className={PRIMARY_BUTTON}
        onClick={() => navigate(LOGIN_ROUTE, { replace: true })}
      >
        {message.action}
      </button>
    </main>
  )
}
