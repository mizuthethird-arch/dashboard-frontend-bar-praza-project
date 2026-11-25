/**
 * The move from the sign-in page to the protected home: the form fades and drifts left, and
 * the home arrives from the right, through the View Transitions API.
 *
 * The page is marked for as long as the transition runs, so the sign-in keyframes in
 * index.css apply only then. A reader who prefers reduced motion, or a browser without the
 * API, navigates at once with no mark.
 */

export const SIGN_IN_MARK = 'signIn'
/** Matches --panel-duration in tokens.css. */
export const SIGN_IN_TRANSITION_MS = 240
const MARK_GRACE_MS = 100

type Navigate = (path: string, options: { replace: boolean; viewTransition: boolean }) => void

let unmark: ReturnType<typeof setTimeout> | undefined

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * True when the transition may run: motion is allowed and the View Transitions API exists.
 * Without matchMedia the motion preference is unknown, so nothing animates.
 */
const canTransition = () =>
  typeof window.matchMedia === 'function' &&
  !reducedMotion() &&
  typeof (document as { startViewTransition?: unknown }).startViewTransition === 'function'

/** Navigates to the signed-in home, with the sign-in transition when the reader allows it. */
export function goSignedIn(navigate: Navigate, path: string) {
  if (!canTransition()) return navigate(path, { replace: true, viewTransition: false })

  clearTimeout(unmark)
  document.documentElement.dataset[SIGN_IN_MARK] = ''
  unmark = setTimeout(
    () => delete document.documentElement.dataset[SIGN_IN_MARK],
    SIGN_IN_TRANSITION_MS + MARK_GRACE_MS,
  )
  return navigate(path, { replace: true, viewTransition: true })
}
