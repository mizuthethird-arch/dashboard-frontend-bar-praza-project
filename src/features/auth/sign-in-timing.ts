// The two waiting views run on timers long enough to be seen, once the API has accepted
// the sign-in; the animations keep their length.

/** How long the lock view stays up: it opens, then holds open a moment. */
export const LOCK_MS = 1800

/** How long the spinner view stays up before the visitor is sent on. */
export const LOADING_MS = 2200

/** How long a refusal toast stays up before it starts to leave. */
export const TOAST_MS = 6000

/** How long the toast takes to leave: the same duration as the --panel-duration token. */
export const TOAST_EXIT_MS = 240
