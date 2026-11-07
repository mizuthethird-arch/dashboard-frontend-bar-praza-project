import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getSession,
  isSignedIn,
  redirectIfSignedIn,
  requireSession,
  SESSION_TTL_MS,
  sessionTimeLeftMs,
  signIn,
  signOut,
} from './session'
import { DASHBOARD_ROUTE, LOGIN_ROUTE } from './routes'

const SESSION = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
}
const HOUR = 60 * 60 * 1000
const START = new Date('2026-11-08T09:00:00Z')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})

afterEach(() => {
  signOut()
  vi.useRealTimers()
})

// Where a loader sends the visitor, or null when it lets them through.
function redirectedTo(loader: () => unknown) {
  try {
    loader()
  } catch (thrown) {
    return (thrown as Response).headers.get('Location')
  }
  return null
}

describe('session', () => {
  it('starts signed out', () => {
    expect(isSignedIn()).toBe(false)
    expect(getSession()).toBeNull()
  })

  it('holds the profile it was given, and none when signed out', () => {
    signIn(SESSION)
    expect(isSignedIn()).toBe(true)
    expect(getSession()).toEqual(SESSION)

    signOut()
    expect(isSignedIn()).toBe(false)
    expect(getSession()).toBeNull()
  })

  it('treats a repeated signIn or signOut as harmless', () => {
    signIn(SESSION)
    signIn(SESSION)
    expect(isSignedIn()).toBe(true)

    signOut()
    signOut()
    expect(isSignedIn()).toBe(false)
  })
})

describe('session lifetime: the sid cookie lasts 24 hours', () => {
  it('is 24 hours long, as the API sets it', () => {
    expect(SESSION_TTL_MS).toBe(24 * HOUR)
  })

  it('is still signed in one millisecond before it ends', () => {
    signIn(SESSION)
    vi.advanceTimersByTime(SESSION_TTL_MS - 1)

    expect(isSignedIn()).toBe(true)
  })

  it('signs out by itself when it ends, and forgets the profile', () => {
    signIn(SESSION)
    vi.advanceTimersByTime(SESSION_TTL_MS)

    expect(isSignedIn()).toBe(false)
    expect(getSession()).toBeNull()
  })

  it('starts the 24 hours again on every sign-in', () => {
    signIn(SESSION)
    vi.advanceTimersByTime(23 * HOUR)
    signIn(SESSION)
    vi.advanceTimersByTime(23 * HOUR)
    expect(isSignedIn()).toBe(true)

    vi.advanceTimersByTime(HOUR)
    expect(isSignedIn()).toBe(false)
  })

  it('stays ended when the clock moves back, because the expired session is cleared', () => {
    signIn(SESSION)
    vi.advanceTimersByTime(SESSION_TTL_MS)
    expect(isSignedIn()).toBe(false)

    vi.setSystemTime(START)

    expect(isSignedIn()).toBe(false)
  })

  it('reports the time left, and none when signed out', () => {
    expect(sessionTimeLeftMs()).toBe(0)

    signIn(SESSION)
    vi.advanceTimersByTime(HOUR)
    expect(sessionTimeLeftMs()).toBe(SESSION_TTL_MS - HOUR)

    signOut()
    expect(sessionTimeLeftMs()).toBe(0)
  })
})

describe('route guards', () => {
  it('sends a signed-out visitor from a protected route to the login page', () => {
    expect(redirectedTo(requireSession)).toBe(LOGIN_ROUTE)
  })

  it('lets a signed-in visitor through a protected route', () => {
    signIn(SESSION)
    expect(redirectedTo(requireSession)).toBeNull()
  })

  it('sends a signed-in visitor from the login page to the dashboard', () => {
    signIn(SESSION)
    expect(redirectedTo(redirectIfSignedIn)).toBe(DASHBOARD_ROUTE)
  })

  it('lets a signed-out visitor see the login page', () => {
    expect(redirectedTo(redirectIfSignedIn)).toBeNull()
  })

  it('treats an expired session as signed out in both guards', () => {
    signIn(SESSION)
    vi.advanceTimersByTime(SESSION_TTL_MS)

    expect(redirectedTo(requireSession)).toBe(LOGIN_ROUTE)
    expect(redirectedTo(redirectIfSignedIn)).toBeNull()
  })
})
