import { useEffect } from 'react'
import {
  applyAnswer,
  decide,
  dropHeldMove,
  fetchSessionCheck,
  hasUnsavedInput,
  holdMove,
  latestTurns,
  RECHECK_MIN_MS,
} from './auth-sync'
import { acknowledgeLogin, listenForLogin } from './cross-tab'
import { LOGIN_ROUTE } from './routes'

/**
 * The login tab that waits for a link opened elsewhere. A sign-in made in another tab is
 * acknowledged and taken to the visitor's home, or held behind the banner while the tab has unsaved
 * input. A return to the tab checks again, at most every RECHECK_MIN_MS. Every answer goes through
 * the tab sync's rule. This watch takes only the sign-in move: the tab sync, which runs on this page
 * too, reloads the loader on a signed-out answer and shows the no-access notice. Once the page is
 * left, a check still in flight changes nothing.
 */
export function useSignInElsewhere(goTo: (path: string) => void) {
  useEffect(() => {
    let active = true
    let lastReturn = -Infinity
    const startTurn = latestTurns()

    const check = async (acknowledge: boolean) => {
      const isCurrent = startTurn()
      const answer = await fetchSessionCheck()
      if (!active || !isCurrent()) return
      if (acknowledge && answer.kind === 'in') acknowledgeLogin()
      applyAnswer(answer, decide(answer, LOGIN_ROUTE), true, {
        unsaved: hasUnsavedInput,
        hold: holdMove,
        run: (action) => {
          if ('to' in action && action.to !== LOGIN_ROUTE) goTo(action.to)
        },
      })
    }
    const stop = listenForLogin(() => void check(true))
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastReturn < RECHECK_MIN_MS) return
      lastReturn = now
      void check(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      stop()
      document.removeEventListener('visibilitychange', onVisible)
      dropHeldMove()
    }
  }, [goTo])
}
