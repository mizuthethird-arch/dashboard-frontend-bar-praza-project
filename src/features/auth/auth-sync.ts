import { toSession } from './api'
import { AUTH_CHANNEL } from './cross-tab'
import { send } from './http'
import { homeFor } from './magic-route'
import { CONSOLE_ROUTE, DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'

/**
 * Keeps the sign-in state the same in every tab of the browser. A tab that changes the session
 * says so with one event name; every other tab then asks the API itself and routes on the
 * answer. The message carries no token, no code and no profile, and a tab never acts on what a
 * message says beyond its name.
 */

/** The storage key of the fallback for a browser without BroadcastChannel. It holds a name and a time. */
export const AUTH_PING_KEY = 'bp-auth-ping'
/** A focus or visibility check runs at most this often. */
export const RECHECK_MIN_MS = 5000

export const AUTH_EVENTS = [
  'login',
  'logout',
  'device-forgotten',
  'session-expired',
  'pin-changed',
  'password-reset',
] as const

export type AuthEvent = (typeof AUTH_EVENTS)[number]

/** Whether a value is one of the event names. Anything else is ignored. */
export function isAuthEvent(value: unknown): value is AuthEvent {
  return typeof value === 'string' && (AUTH_EVENTS as readonly string[]).includes(value)
}

/** What the API said about the visitor's session, read from GET /me. */
export type SessionCheck =
  { kind: 'in'; role: string } | { kind: 'out' } | { kind: 'no-access' } | { kind: 'unknown' }

/** Where a tab goes, or that its login page must load again to pick the right view. */
export type SyncAction = { to: string; state?: { noAccess: true } } | { revalidate: true }

const PROTECTED_ROUTES: readonly string[] = [DASHBOARD_ROUTE, CONSOLE_ROUTE, PIN_NEW_ROUTE]

/**
 * The routing rule. A signed-in visitor on a public page goes to their home. A signed-out visitor
 * on a protected page goes to the login, which picks the PIN screen or the email form itself.
 * A 403 opens the login with the no-access notice. Anything unknown changes nothing.
 */
export function decide(check: SessionCheck, path: string): SyncAction | null {
  const protectedPage = PROTECTED_ROUTES.includes(path)
  switch (check.kind) {
    case 'in':
      return protectedPage ? null : { to: homeFor(check.role) }
    case 'out':
      if (protectedPage) return { to: LOGIN_ROUTE }
      return path === LOGIN_ROUTE ? { revalidate: true } : null
    case 'no-access':
      return { to: LOGIN_ROUTE, state: { noAccess: true } }
    case 'unknown':
      return null
  }
}

const IGNORED_INPUTS = ['button', 'checkbox', 'hidden', 'radio', 'reset', 'submit']

/** True when a text field on the page holds something the visitor typed and has not sent. */
export function hasUnsavedInput(root: ParentNode = document): boolean {
  return Array.from(
    root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'),
  ).some((field) => !IGNORED_INPUTS.includes(field.type) && field.value !== '')
}

/** The check in flight, shared so that two events that arrive together get one answer. */
let inFlight: Promise<SessionCheck> | undefined

async function readSessionCheck(): Promise<SessionCheck> {
  const response = await send('/me')
  if (!response) return { kind: 'unknown' }
  if (response.status === 401) return { kind: 'out' }
  if (response.status === 403) return { kind: 'no-access' }
  if (response.status !== 200) return { kind: 'unknown' }
  const session = await response.json().then(toSession, () => undefined)
  return session ? { kind: 'in', role: session.staff.role } : { kind: 'unknown' }
}

/** Asks GET /me, sharing one request between callers that overlap. */
export function fetchSessionCheck(): Promise<SessionCheck> {
  inFlight ??= readSessionCheck().finally(() => {
    inFlight = undefined
  })
  return inFlight
}

export type SyncDeps = {
  checkSession: () => Promise<SessionCheck>
  currentPath: () => string
  navigate: (to: string, options: { replace: true; state?: unknown }) => void
  revalidate: () => void
  unsaved: () => boolean
  hold: (resume: () => void) => void
  now: () => number
}

/**
 * The sync of one tab, without the browser's plumbing so it can be tested. An event checks the
 * session once; a focus or visibility change checks at most every RECHECK_MIN_MS. With unsaved
 * input the move waits behind the banner.
 */
export function createAuthSync(deps: SyncDeps) {
  let stopped = false
  let lastCheck = -Infinity

  const run = (action: SyncAction) => {
    if ('revalidate' in action) return deps.revalidate()
    deps.navigate(action.to, { replace: true, state: action.state })
  }

  const check = async () => {
    const answer = await deps.checkSession()
    if (stopped) return
    const action = decide(answer, deps.currentPath())
    if (!action) return
    if (deps.unsaved()) return deps.hold(() => run(action))
    run(action)
  }

  return {
    handleEvent: async () => {
      if (!stopped) await check()
    },
    handleReturn: async () => {
      if (stopped) return
      const now = deps.now()
      if (now - lastCheck < RECHECK_MIN_MS) return
      lastCheck = now
      await check()
    },
    stop: () => {
      stopped = true
    },
  }
}

/** The move waiting behind the banner: its resume function, or null. */
let held: (() => void) | null = null
const listeners = new Set<() => void>()

/** Holds a move behind the banner. Replaces a move that was held before. */
export function holdMove(resume: () => void) {
  held = resume
  listeners.forEach((listener) => listener())
}

export function heldMove(): (() => void) | null {
  return held
}

/** Takes the held move, if any, so it runs once. */
export function releaseHeld(): (() => void) | null {
  const resume = held
  if (!resume) return null
  held = null
  listeners.forEach((listener) => listener())
  return resume
}

export function subscribeHeld(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === 'function' ? new BroadcastChannel(AUTH_CHANNEL) : null
}

/**
 * The channel this tab listens on, while it listens. A channel object never hears its own
 * messages, but every other object of the same name in the same tab does, so a tab announces
 * through the object it listens on and never reacts to its own event.
 */
let listening: BroadcastChannel | null = null

/** Tells the other tabs that the session changed. Only the event name travels. */
export function announceAuthEvent(type: AuthEvent): void {
  if (listening) {
    listening.postMessage({ type })
    return
  }
  const channel = openChannel()
  if (channel) {
    channel.postMessage({ type })
    channel.close()
    return
  }
  try {
    localStorage.setItem(AUTH_PING_KEY, JSON.stringify({ type, at: Date.now() }))
  } catch {
    return
  }
}

function typeOf(value: unknown): unknown {
  return typeof value === 'object' && value !== null
    ? (value as { type?: unknown }).type
    : undefined
}

function pingType(raw: string | null): AuthEvent | undefined {
  try {
    const type = typeOf(JSON.parse(raw ?? 'null'))
    return isAuthEvent(type) ? type : undefined
  } catch {
    return undefined
  }
}

export type SyncRouter = {
  state: { location: { pathname: string } }
  navigate: (to: string, options: { replace: true; state?: unknown }) => unknown
  revalidate: () => unknown
}

/**
 * Starts the sync of this tab for the router. Returns the stop, which the app calls when it
 * unmounts. Without BroadcastChannel the storage event carries the name, and focus and
 * visibility catch a tab up.
 */
export function startAuthSync(router: SyncRouter): () => void {
  const sync = createAuthSync({
    checkSession: fetchSessionCheck,
    currentPath: () => router.state.location.pathname,
    navigate: (to, options) => {
      void router.navigate(to, options)
    },
    revalidate: () => {
      void router.revalidate()
    },
    unsaved: () => hasUnsavedInput(),
    hold: holdMove,
    now: () => Date.now(),
  })

  const channel = openChannel()
  const onMessage = (event: MessageEvent) => {
    if (isAuthEvent(typeOf(event.data))) void sync.handleEvent()
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === AUTH_PING_KEY && pingType(event.newValue)) void sync.handleEvent()
  }
  const onFocus = () => void sync.handleReturn()
  const onVisible = () => {
    if (document.visibilityState === 'visible') void sync.handleReturn()
  }

  if (channel) {
    channel.onmessage = onMessage
    listening = channel
  } else window.addEventListener('storage', onStorage)
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisible)

  return () => {
    sync.stop()
    if (listening === channel) listening = null
    channel?.close()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
