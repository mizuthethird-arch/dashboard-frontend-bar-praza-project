// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { useSignInElsewhere } from './useSignInElsewhere'
import { AUTH_CHANNEL } from './cross-tab'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
})

// A login tab that waits: it uses the hook and reports where it was sent.
function Waiting({ goTo }: { goTo: (path: string) => void }) {
  useSignInElsewhere(goTo)
  return null
}

// Another tab on the same channel, so the test can say "signed in over there".
function signInElsewhere() {
  const other = new BroadcastChannel(AUTH_CHANNEL)
  other.postMessage({ type: 'logged-in' })
  return other
}

function answerMe(status: number, body?: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  )
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the waiting login tab', () => {
  it('goes to the home of the role when another tab signs in and /me confirms it', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(<Waiting goTo={goTo} />)

    const other = signInElsewhere()
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/console'))
    other.close()
  })

  it('does not go anywhere when /me says the visitor is not signed in', async () => {
    answerMe(401)
    const goTo = vi.fn()
    render(<Waiting goTo={goTo} />)

    const other = signInElsewhere()
    await settle()
    other.close()

    expect(goTo).not.toHaveBeenCalled()
  })

  it('goes to the dashboard for any role other than kitchen and floor', async () => {
    answerMe(200, profile('bartender'))
    const goTo = vi.fn()
    render(<Waiting goTo={goTo} />)

    const other = signInElsewhere()
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/dashboard'))
    other.close()
  })

  it('checks the session again when the tab comes back into view', async () => {
    answerMe(200, profile('owner'))
    const goTo = vi.fn()
    render(<Waiting goTo={goTo} />)

    document.dispatchEvent(new Event('visibilitychange'))

    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/dashboard'))
  })

  it('does not check again while the tab is hidden', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    render(<Waiting goTo={vi.fn()} />)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    document.dispatchEvent(new Event('visibilitychange'))
    await settle()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stops listening when the page is left', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    const { unmount } = render(<Waiting goTo={goTo} />)
    unmount()

    const other = signInElsewhere()
    await settle()
    other.close()

    expect(goTo).not.toHaveBeenCalled()
  })
})
