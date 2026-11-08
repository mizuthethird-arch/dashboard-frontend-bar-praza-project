import { useEffect } from 'react'
import { acknowledgeLogin, listenForLogin } from './cross-tab'
import { homeFor } from './magic-route'
import { readSession } from './session'

// The login tab that is waiting for a link opened elsewhere. When another tab signs in, this one
// checks the session with the API, answers the signing tab, and goes on to the visitor's home.
// It checks again when the tab regains focus, in case the sign-in happened while it was hidden.
export function useSignInElsewhere(goTo: (path: string) => void) {
  useEffect(() => {
    const check = async (answer: boolean) => {
      const session = await readSession()
      if (!session) return
      const home = homeFor(session.staff.role)
      if (!home) return
      if (answer) acknowledgeLogin()
      goTo(home)
    }
    const stop = listenForLogin(() => void check(true))
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [goTo])
}
