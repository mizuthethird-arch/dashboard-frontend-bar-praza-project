export type Support = 'ready' | 'needs_install' | 'unsupported'

export interface PushEnv {
  userAgent: string
  maxTouchPoints: number
  standalone: boolean
  serviceWorker: boolean
  pushManager: boolean
  notification: boolean
}

export interface PushDeps {
  fetcher: typeof fetch
  requestPermission: () => Promise<NotificationPermission>
  serviceWorker: ServiceWorkerContainer
}

export type Outcome = { ok: true; id: string } | { ok: false; reason: 'denied' | 'failed' }

const SUBSCRIPTIONS = '/api/v1/push/subscriptions'

/** Whether this tablet can get a push now, must install the app first (iPad Safari), or cannot. */
export function supportOf(env: PushEnv): Support {
  const ios =
    /iPhone|iPad|iPod/.test(env.userAgent) ||
    (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1)
  if (ios && !env.standalone) return 'needs_install'
  return env.serviceWorker && env.pushManager && env.notification ? 'ready' : 'unsupported'
}

/** What this browser offers for push. */
export function currentEnv(): PushEnv {
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: (navigator as Navigator & { standalone?: boolean }).standalone === true,
    serviceWorker: 'serviceWorker' in navigator,
    pushManager: 'PushManager' in window,
    notification: 'Notification' in window,
  }
}

/** The real browser pieces the push client needs. */
export function browserDeps(): PushDeps {
  return {
    fetcher: (input, init) => fetch(input, init),
    requestPermission: () => Notification.requestPermission(),
    serviceWorker: navigator.serviceWorker,
  }
}

/** Decodes the url-safe base64 key the browser needs to subscribe. */
export function urlBase64ToBytes(value: string): Uint8Array {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/')
  const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|; )(?:__Host-)?bp_csrf=([^;]*)/)
  return match ? decodeURIComponent(match[1] ?? '') : ''
}

async function browserSubscription(deps: PushDeps): Promise<PushSubscriptionJSON> {
  const key = (await (await deps.fetcher('/api/v1/push/vapid-key')).json()) as {
    public_key?: string
  }
  if (key.public_key === undefined) throw new Error('no key')
  const registration = await deps.serviceWorker.ready
  const existing = await registration.pushManager.getSubscription()
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToBytes(key.public_key) as BufferSource,
    }))
  return subscription.toJSON()
}

/** Asks permission (call it straight from a tap), and registers this device. */
export async function enablePush(deps: PushDeps): Promise<Outcome> {
  if ((await deps.requestPermission()) !== 'granted') return { ok: false, reason: 'denied' }
  return registerPush(deps)
}

/** Subscribes this device and registers it with notify under the role the person has now. */
export async function registerPush(deps: PushDeps): Promise<Outcome> {
  try {
    const subscription = await browserSubscription(deps)
    const response = await deps.fetcher(SUBSCRIPTIONS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken() },
      body: JSON.stringify({ kind: 'staff', locale: 'es', subscription }),
    })
    if (!response.ok) return { ok: false, reason: 'failed' }
    const id = ((await response.json()) as { id?: string }).id
    return id === undefined ? { ok: false, reason: 'failed' } : { ok: true, id }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** Removes this tablet from notify. A subscription that is already gone counts as removed. */
export async function disablePush(deps: PushDeps, id: string): Promise<boolean> {
  try {
    const response = await deps.fetcher(`${SUBSCRIPTIONS}/${id}`, { method: 'DELETE' })
    return response.ok || response.status === 404
  } catch {
    return false
  }
}
