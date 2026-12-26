import { readMe } from '../../shared/api/me'
import { send } from '../../shared/api/http'
import { homeFor } from './magic-route'
import { LOGIN_ROUTE, PROTECTED_ROUTES } from './routes'
import { onSessionExpired } from '../../shared/api/session-expired'
import { startUse } from '../../shared/last-use'

/**
 * Keeps the sign-in state the same in every tab of the browser. A tab that changes the session
 * says so with one event name; every other tab then asks the API itself and routes on the
 * answer. The message carries no token, no code and no profile, and a tab never acts on what a
 * message says beyond its name.
 */

/** The one BroadcastChannel name every auth message of this browser travels on. */
export const AUTH_CHANNEL = 'bp-auth'
/** How long a tab that signed in waits for another tab to take the sign-in. */
export const ACK_WAIT_MS = 500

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

/**
 * The router matches a path without regard to case, a trailing slash or percent-encoding, so the
 * routing rule does too. A path that is not valid encoding is read as it is.
 */
function normalisePath(path: string): string {
  return decodePath(path).replace(/\/+$/, '').toLowerCase()
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}

/**
 * The routing rule. A signed-in visitor on a public page goes to their home. A signed-out visitor
 * on a protected page goes to the login, which picks the PIN screen or the email form itself.
 * A 403 opens the login with the no-access notice. Anything unknown changes nothing.
 */
export function decide(check: SessionCheck, rawPath: string): SyncAction | null {
  const path = normalisePath(rawPath)
  const protectedPage = PROTECTED_ROUTES.some((route) => route === path)
  switch (check.kind) {
    case 'in':
      return protectedPage ? null : { to: homeFor() }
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

async function readSessionCheck(): Promise<SessionCheck> {
  const response = await send('/me')
  if (!response) return { kind: 'unknown' }
  if (response.status === 401) return { kind: 'out' }
  if (response.status === 403) return { kind: 'no-access' }
  if (response.status !== 200) return { kind: 'unknown' }
  const me = await response.json().then(readMe, () => undefined)
  return me ? { kind: 'in', role: me.role } : { kind: 'unknown' }
}

/**
 * Asks GET /me afresh for every check. A request sent before a check's trigger may predate the
 * event that caused it, so no check reuses another check's request.
 */
export function fetchSessionCheck(): Promise<SessionCheck> {
  return readSessionCheck()
}

/**
 * Starts the turns of one checker. A check's answer is applied only while its turn is the newest
 * one, so an older answer that arrives late never overwrites a newer one.
 */
export function latestTurns(): () => () => boolean {
  let latest = 0
  return () => {
    const turn = ++latest
    return () => turn === latest
  }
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

export type ApplyDeps = {
  unsaved: () => boolean
  hold: (resume: () => void) => void
  run: (action: SyncAction) => void
}

/**
 * The one rule for a checked answer, used by the tab sync and by the login tab's watch. A sign-in
 * waits behind the banner while the tab has unsaved input. Any other answer drops a held sign-in,
 * and runs its move if it has one. An unknown answer changes nothing, and a non-sign-in answer
 * that finds a session changes nothing either.
 */
export function applyAnswer(
  answer: SessionCheck,
  action: SyncAction | null,
  signIn: boolean,
  deps: ApplyDeps,
): void {
  if (answer.kind === 'unknown') return
  if (answer.kind === 'in' && !signIn) return
  if (action && answer.kind === 'in' && deps.unsaved()) {
    deps.hold(() => deps.run(action))
    return
  }
  dropHeldMove()
  if (action) deps.run(action)
}

/**
 * The sync of one tab, without the browser's plumbing so it can be tested. An event checks the
 * session once; a focus or visibility change checks at most every RECHECK_MIN_MS. Only a login
 * event or a return to the tab can announce a sign-in made elsewhere. A sign-in stays pending until
 * an answer that is not unknown arrives, so a newer check for another event cannot cancel it.
 */
export function createAuthSync(deps: SyncDeps) {
  let stopped = false
  let lastCheck = -Infinity
  let awaitingSignIn = false
  const startTurn = latestTurns()

  const run = (action: SyncAction) => {
    if ('revalidate' in action) return deps.revalidate()
    deps.navigate(action.to, { replace: true, state: action.state })
  }

  const check = async (signIn: boolean) => {
    if (signIn) awaitingSignIn = true
    const isCurrent = startTurn()
    const answer = await deps.checkSession()
    if (stopped || !isCurrent()) return
    const signedIn = awaitingSignIn
    if (answer.kind !== 'unknown') awaitingSignIn = false
    applyAnswer(answer, decide(answer, deps.currentPath()), signedIn, {
      unsaved: deps.unsaved,
      hold: deps.hold,
      run,
    })
  }

  return {
    handleEvent: async (type: AuthEvent) => {
      if (!stopped) await check(type === 'login')
    },
    handleReturn: async () => {
      if (stopped) return
      const now = deps.now()
      if (now - lastCheck < RECHECK_MIN_MS) return
      lastCheck = now
      await check(true)
    },
    stop: () => {
      stopped = true
    },
  }
}

/** The move waiting behind the banner: its resume function, or null. */
let held: (() => void) | null = null
const listeners = new Set<() => void>()

export const SIGNED_IN_ELSEWHERE_NOTICE = 'Sesión iniciada en otra pestaña.'
export const SESSION_EXPIRED_NOTICE = 'La sesión ha caducado.'
let notice = SIGNED_IN_ELSEWHERE_NOTICE

/** Holds a move behind the banner with its notice. Replaces a move that was held before. */
export function holdMove(resume: () => void, why = SIGNED_IN_ELSEWHERE_NOTICE) {
  held = resume
  notice = why
  listeners.forEach((listener) => listener())
}

export function heldMove(): (() => void) | null {
  return held
}

/** What the banner says about the held move. */
export function heldNotice(): string {
  return notice
}

/** Forgets the held move without running it, when a later answer makes it out of date. */
export function dropHeldMove(): void {
  if (!held) return
  held = null
  listeners.forEach((listener) => listener())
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

/** Tells the other tabs that the session changed. Only the event name travels. A sign-in here starts the time of use. */
export function announceAuthEvent(type: AuthEvent): void {
  if (type === 'login') startUse()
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

  const leaveExpiredSession = () => {
    announceAuthEvent('session-expired')
    const goToLogin = () => void router.navigate(LOGIN_ROUTE, { replace: true })
    if (hasUnsavedInput()) holdMove(goToLogin, SESSION_EXPIRED_NOTICE)
    else goToLogin()
  }
  const stopExpiry = onSessionExpired(leaveExpiredSession)

  const channel = openChannel()
  const onMessage = (event: MessageEvent) => {
    const type = typeOf(event.data)
    if (isAuthEvent(type)) void sync.handleEvent(type)
  }
  const onStorage = (event: StorageEvent) => {
    const type = pingType(event.newValue)
    if (event.key === AUTH_PING_KEY && type) void sync.handleEvent(type)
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
    stopExpiry()
    if (listening === channel) listening = null
    channel?.close()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

type LoginMessage = { type: 'logged-in' } | { type: 'ack' }

/**
 * Says "logged in" after a magic link signs in a second tab. Resolves true when the waiting login
 * tab answers within ACK_WAIT_MS, so this tab can stop; false when nobody answers.
 */
export function announceLogin(): Promise<boolean> {
  const channel = openChannel()
  if (!channel) return Promise.resolve(false)
  return new Promise((resolve) => {
    const finish = (acked: boolean) => {
      clearTimeout(timer)
      channel.close()
      resolve(acked)
    }
    channel.onmessage = (event: MessageEvent<LoginMessage>) => {
      if (event.data?.type === 'ack') finish(true)
    }
    const timer = setTimeout(() => finish(false), ACK_WAIT_MS)
    channel.postMessage({ type: 'logged-in' } satisfies LoginMessage)
  })
}

/** Calls onLogin when another tab says "logged in". Returns the stop. */
export function listenForLogin(onLogin: () => void): () => void {
  const channel = openChannel()
  if (!channel) return () => {}
  channel.onmessage = (event: MessageEvent<LoginMessage>) => {
    if (event.data?.type === 'logged-in') onLogin()
  }
  return () => channel.close()
}

/** Answers the tab that signed in, once this tab has confirmed the session. */
export function acknowledgeLogin(): void {
  const channel = openChannel()
  if (!channel) return
  channel.postMessage({ type: 'ack' } satisfies LoginMessage)
  channel.close()
}
