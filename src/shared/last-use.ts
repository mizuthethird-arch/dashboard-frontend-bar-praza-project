/**
 * When a person last used the panel in this browser. All tabs share the one time; it says nothing
 * about who the person is. Only a press, a key or a touch counts, never a request the page sends.
 */
export const LAST_USE_KEY = 'bp-last-use'

/** Without use for this long the panel counts as left alone. */
const LIMIT_MS = 12 * 60 * 60 * 1000
/** A clock that is set right may leave a time slightly ahead; one further ahead is not trusted. */
const CLOCK_SLACK_MS = 5 * 60 * 1000
const WRITE_EVERY_MS = 30_000
const TOUCHES = ['pointerdown', 'keydown', 'touchstart'] as const

/** A real sign-in: the time starts now, whatever was stored. */
export function startUse(): void {
  try {
    localStorage.setItem(LAST_USE_KEY, String(Date.now()))
  } catch {
    // Without storage the panel counts as not used, which is the safe side.
  }
}

/** True when the last use is less than 12 hours ago. False when it is unknown. */
export function wasUsedRecently(): boolean {
  try {
    // Nothing stored or no number gives NaN, which is in neither limit.
    const age = Date.now() - Number.parseInt(localStorage.getItem(LAST_USE_KEY) ?? '', 10)
    return age < LIMIT_MS && age >= -CLOCK_SLACK_MS
  } catch {
    return false
  }
}

/** A touch moves the time on, but never starts it again: after 12 hours only a sign-in does. */
export function noteUse(): void {
  if (wasUsedRecently()) startUse()
}

/** Notes the touches on this page, at most one every 30 seconds. Returns the stop. */
export function watchUse(): () => void {
  let noted = 0
  const onTouch = (event: Event) => {
    // A key that stays down, such as with something lying on it, is no person at work.
    if (event instanceof KeyboardEvent && event.repeat) return
    if (Math.abs(Date.now() - noted) < WRITE_EVERY_MS) return
    noted = Date.now()
    noteUse()
  }
  const options = { capture: true, passive: true }
  TOUCHES.forEach((type) => window.addEventListener(type, onTouch, options))
  return () => TOUCHES.forEach((type) => window.removeEventListener(type, onTouch, options))
}
