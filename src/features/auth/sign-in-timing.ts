// There is no sign-in service yet, so the two waiting views run on timers long
// enough to be seen. A real response replaces them; the animations keep their length.

/** How long the lock view stays up: it opens, then holds open a moment. */
export const LOCK_MS = 1800

/** How long the spinner view stays up before the visitor is sent on. */
export const LOADING_MS = 2200
