/**
 * Theme change animation: the new theme grows out of the control that was pressed.
 *
 * Uses the View Transitions API, which the browser already ships — no animation
 * dependency is bundled for a single reveal. When the API is missing, or the reader
 * asks for reduced motion, the theme switches instantly.
 */

export type RevealOrigin = { x: number; y: number }

type ViewTransitionLike = { ready: Promise<void> }

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => ViewTransitionLike
}

/** Apple-style ease-out: fast start, long settle, no overshoot. */
export const THEME_REVEAL_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
export const THEME_REVEAL_MS = 550

/** Distance from the origin to the farthest viewport corner. */
export function themeRevealRadius(origin: RevealOrigin, width: number, height: number) {
  const horizontal = Math.max(origin.x, width - origin.x)
  const vertical = Math.max(origin.y, height - origin.y)
  return Math.ceil(Math.hypot(horizontal, vertical))
}

export function themeRevealKeyframes(origin: RevealOrigin, radius: number): [string, string] {
  return [
    `circle(0px at ${origin.x}px ${origin.y}px)`,
    `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
  ]
}

/**
 * Runs `update` inside a view transition and reveals the new snapshot with a circle
 * growing from `origin`. Returns whether a transition actually played.
 */
export function startThemeReveal(
  update: () => void,
  origin: RevealOrigin,
  reducedMotion: boolean,
): boolean {
  const start = (document as ViewTransitionDocument).startViewTransition

  if (reducedMotion || typeof start !== 'function') {
    update()
    return false
  }

  const radius = themeRevealRadius(origin, window.innerWidth, window.innerHeight)
  const transition = start.call(document, update)

  transition.ready
    .then(() => {
      if (typeof document.documentElement.animate !== 'function') return
      document.documentElement.animate(
        themeRevealKeyframes(origin, radius).map((clipPath) => ({ clipPath })),
        {
          duration: THEME_REVEAL_MS,
          easing: THEME_REVEAL_EASE,
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {
      /* The browser skipped the transition; the theme change already happened. */
    })

  return true
}

/** Centre of a control, in viewport coordinates. */
export function revealOriginFrom(element: Element): RevealOrigin {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}
