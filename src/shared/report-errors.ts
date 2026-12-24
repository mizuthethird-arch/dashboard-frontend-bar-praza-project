const MAX_ERRORS = 5

/**
 * Sends the errors of the page to the bar's own logs, without cookies or anything that names the
 * person. The address keeps only its path, because a link can carry a token after it.
 */
export function createErrorReporter(win: Window & typeof globalThis): (error: unknown) => void {
  let sent = 0
  return (error) => {
    sent += 1
    if (sent > MAX_ERRORS) return
    const { message, stack } = error instanceof win.Error ? error : new win.Error(String(error))
    const body = {
      app: 'panel',
      message: (message || 'error').slice(0, 300),
      stack: (stack ?? '').slice(0, 3000),
      page: win.location.pathname.slice(0, 200),
    }
    win
      .fetch('/api/v1/analytics/errors', {
        method: 'POST',
        keepalive: true,
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      .catch(() => undefined)
  }
}

/** Reports what nobody caught. Answers the reporter, for the errors React catches while it draws. */
export function watchErrors(win: Window & typeof globalThis): (error: unknown) => void {
  const report = createErrorReporter(win)
  win.addEventListener('error', (event) => report(event.error ?? event.message))
  win.addEventListener('unhandledrejection', (event) => report(event.reason))
  return report
}
