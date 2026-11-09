// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SIGN_IN_MARK, SIGN_IN_TRANSITION_MS, goSignedIn } from './sign-in-transition'

type Navigate = (path: string, options: { replace: boolean; viewTransition: boolean }) => void

const motionAllowed = () => vi.stubGlobal('matchMedia', () => ({ matches: false }))
const reducedMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
  }))

beforeEach(() => {
  vi.useFakeTimers()
  motionAllowed()
  delete document.documentElement.dataset[SIGN_IN_MARK]
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete (document as { startViewTransition?: unknown }).startViewTransition
  delete document.documentElement.dataset[SIGN_IN_MARK]
})

const withViewTransitions = () => {
  const start = vi.fn((update: () => void) => {
    update()
    return { ready: Promise.resolve(), finished: Promise.resolve() }
  })
  ;(document as { startViewTransition?: unknown }).startViewTransition = start
  return start
}

describe('the sign-in transition', () => {
  it('marks the page and navigates inside a view transition when motion is allowed', () => {
    withViewTransitions()
    const navigate = vi.fn<Navigate>()

    goSignedIn(navigate, '/dashboard')

    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBe('')
    expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true, viewTransition: true })
  })

  it('the mark is removed once the transition has had its time', () => {
    withViewTransitions()
    goSignedIn(vi.fn<Navigate>(), '/dashboard')

    vi.advanceTimersByTime(SIGN_IN_TRANSITION_MS + 100)

    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBeUndefined()
  })

  it('with reduced motion it navigates at once, with no mark and no transition', () => {
    reducedMotion()
    const start = withViewTransitions()
    const navigate = vi.fn<Navigate>()

    goSignedIn(navigate, '/dashboard')

    expect(start).not.toHaveBeenCalled()
    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBeUndefined()
    expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true, viewTransition: false })
  })

  it('without the View Transitions API it navigates with no transition', () => {
    const navigate = vi.fn<Navigate>()

    goSignedIn(navigate, '/console')

    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBeUndefined()
    expect(navigate).toHaveBeenCalledWith('/console', { replace: true, viewTransition: false })
  })

  it('without matchMedia the motion is unknown, so it navigates with no transition', () => {
    vi.stubGlobal('matchMedia', undefined)
    withViewTransitions()
    const navigate = vi.fn<Navigate>()

    goSignedIn(navigate, '/dashboard')

    expect(navigate).toHaveBeenCalledWith('/dashboard', { replace: true, viewTransition: false })
  })

  it('a second sign-in restarts the mark, so the first timer does not remove it early', () => {
    withViewTransitions()
    goSignedIn(vi.fn<Navigate>(), '/dashboard')
    vi.advanceTimersByTime(SIGN_IN_TRANSITION_MS / 2)
    goSignedIn(vi.fn<Navigate>(), '/dashboard')

    vi.advanceTimersByTime(SIGN_IN_TRANSITION_MS / 2 + 100)
    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBe('')

    vi.advanceTimersByTime(SIGN_IN_TRANSITION_MS / 2)
    expect(document.documentElement.dataset[SIGN_IN_MARK]).toBeUndefined()
  })
})
