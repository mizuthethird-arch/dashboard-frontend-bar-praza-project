// Tells the other tabs of this browser that a sign-in happened. A link opened in a second tab
// signs that tab in; the login tab that was waiting hears it and goes on to the panel. Only
// the message type travels: never a token, a code or a profile.
export const AUTH_CHANNEL = 'bp-auth'
export const ACK_WAIT_MS = 500

type AuthMessage = { type: 'logged-in' } | { type: 'ack' }

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'function' ? new BroadcastChannel(AUTH_CHANNEL) : null
}

// Says "logged in". Resolves true when another tab answers within the wait: that tab has
// taken the sign-in, so this one can stop. Resolves false when nobody answers.
export function announceLogin(): Promise<boolean> {
  const channel = openChannel()
  if (!channel) return Promise.resolve(false)
  return new Promise((resolve) => {
    const finish = (acked: boolean) => {
      clearTimeout(timer)
      channel.close()
      resolve(acked)
    }
    channel.onmessage = (event: MessageEvent<AuthMessage>) => {
      if (event.data?.type === 'ack') finish(true)
    }
    const timer = setTimeout(() => finish(false), ACK_WAIT_MS)
    channel.postMessage({ type: 'logged-in' } satisfies AuthMessage)
  })
}

// Listens for a login in another tab and calls onLogin for it. The waiting tab checks the
// session itself before it answers, so onLogin decides what happens next. Returns the stop.
export function listenForLogin(onLogin: () => void): () => void {
  const channel = openChannel()
  if (!channel) return () => {}
  channel.onmessage = (event: MessageEvent<AuthMessage>) => {
    if (event.data?.type === 'logged-in') onLogin()
  }
  return () => channel.close()
}

// Replies to the tab that signed in, once this tab has confirmed the session.
export function acknowledgeLogin(): void {
  const channel = openChannel()
  if (!channel) return
  channel.postMessage({ type: 'ack' } satisfies AuthMessage)
  channel.close()
}
