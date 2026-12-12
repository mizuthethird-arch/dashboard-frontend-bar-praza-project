let handler: (() => void) | null = null
let reported = false

/** Sets what the app does when a call finds the session gone. Returns the stop. */
export function onSessionExpired(next: () => void): () => void {
  handler = next
  return () => {
    if (handler === next) handler = null
  }
}

/** Runs the handler for a 401, once until a session is confirmed again. */
export function reportSessionExpired(): void {
  if (reported) return
  reported = true
  handler?.()
}

/** Called when GET /me confirms a session, so the next 401 is handled again. */
export function sessionConfirmed(): void {
  reported = false
}
