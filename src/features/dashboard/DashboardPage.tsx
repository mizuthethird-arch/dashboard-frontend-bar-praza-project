import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { PRIMARY_BUTTON } from '../auth/controls'
import { announceAuthEvent } from '../auth/auth-sync'
import { endSession } from '../auth/session'
import { LOGIN_ROUTE } from '../auth/routes'

// Placeholder: the real dashboard arrives with its own task. It exists so the
// sign-in sequence has somewhere to end.
//
// TEST ONLY: the sign-out button ends the staff session on the API and returns to the login
// page, so the login can be tried again. Remove it with the rest of the test scaffolding.
export function DashboardPage() {
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  // A ref, not the state, guards the second press: it is set before the re-render lands.
  const started = useRef(false)

  const signOut = async () => {
    if (started.current) return
    started.current = true
    setSigningOut(true)
    await endSession()
    announceAuthEvent('logout')
    navigate(LOGIN_ROUTE, { replace: true })
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-paper px-4 font-body text-ink">
      <h1 className="[font:var(--text-heading)]">Dashboard</h1>
      <button
        type="button"
        disabled={signingOut}
        onClick={signOut}
        className={`${PRIMARY_BUTTON} disabled:pointer-events-none disabled:opacity-40`}
      >
        Cerrar sesión (prueba)
      </button>
    </main>
  )
}
