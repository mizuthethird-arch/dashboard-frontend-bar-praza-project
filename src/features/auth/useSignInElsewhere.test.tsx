// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { useSignInElsewhere } from './useSignInElsewhere'
import { AUTH_CHANNEL } from './cross-tab'
import { heldMove, releaseHeld } from './auth-sync'

const profile = (role: string) => ({
  user: { id: 'u1', email: 'ana@praza.es', displayName: 'Ana Ruiz' },
  staff: { id: 's1', venueId: 'v1', role },
  staff_id: 's1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Ana Ruiz',
  role,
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
  releaseHeld()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the waiting login tab', () => {
  it('goes to the home of the role when another tab signs in and /me confirms it', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(<Waiting goTo={goTo} />)

    const other = signInElsewhere()
    await waitFor(() => expect(goTo).toHaveBeenCalledWith('/dashboard'))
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

  it('holds the move behind the banner while the login tab has unsaved input', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const other = signInElsewhere()
    await waitFor(() => expect(heldMove()).not.toBeNull())
    other.close()
    expect(goTo).not.toHaveBeenCalled()

    releaseHeld()?.()
    expect(goTo).toHaveBeenCalledWith('/dashboard')
  })

  it('drops the held move when a later sign-in finds the visitor signed out', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const first = signInElsewhere()
    await waitFor(() => expect(heldMove()).not.toBeNull())
    first.close()

    answerMe(401)
    const second = signInElsewhere()
    await waitFor(() => expect(heldMove()).toBeNull())
    second.close()
    expect(goTo).not.toHaveBeenCalled()
  })

  it('keeps the held move when the session check cannot be completed', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const first = signInElsewhere()
    await waitFor(() => expect(heldMove()).not.toBeNull())
    first.close()

    answerMe(500)
    const second = signInElsewhere()
    await settle()
    second.close()

    expect(heldMove()).not.toBeNull()
    expect(goTo).not.toHaveBeenCalled()
  })

  it('drops the held move when another sign-in finds the visitor without access', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const first = signInElsewhere()
    await waitFor(() => expect(heldMove()).not.toBeNull())
    first.close()

    answerMe(403)
    const second = signInElsewhere()
    await waitFor(() => expect(heldMove()).toBeNull())
    second.close()
    expect(goTo).not.toHaveBeenCalled()
  })

  it('does not hold a move for a check that finishes after the page was left', async () => {
    let finish: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (finish = resolve))),
    )
    const goTo = vi.fn()
    const { unmount } = render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const other = signInElsewhere()
    await settle()
    unmount()
    finish(new Response(JSON.stringify(profile('kitchen')), { status: 200 }))
    await settle()
    other.close()

    expect(heldMove()).toBeNull()
    expect(goTo).not.toHaveBeenCalled()
  })

  it('checks again on a return to the tab at most once every five seconds', async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(profile('kitchen')), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    try {
      render(<Waiting goTo={vi.fn()} />)

      document.dispatchEvent(new Event('visibilitychange'))
      await settle()
      document.dispatchEvent(new Event('visibilitychange'))
      await settle()

      expect(fetchMock).toHaveBeenCalledTimes(1)
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
    }
  })

  it('holds a sign-in found on a return to the tab while the login tab has unsaved input', async () => {
    answerMe(200, profile('kitchen'))
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      await waitFor(() => expect(heldMove()).not.toBeNull())
      expect(goTo).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(document, 'visibilityState')
    }
  })

  it('leaves nothing held and goes nowhere when a sign-in finds the visitor signed out', async () => {
    answerMe(401)
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const other = signInElsewhere()
    await settle()
    other.close()

    expect(heldMove()).toBeNull()
    expect(goTo).not.toHaveBeenCalled()
  })

  it('ignores an older answer when a newer check has started', async () => {
    const replies: Array<(response: Response) => void> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => replies.push(resolve))),
    )
    const goTo = vi.fn()
    render(
      <>
        <Waiting goTo={goTo} />
        <input aria-label="Correo electrónico" defaultValue="ana@praza.es" />
      </>,
    )

    const first = signInElsewhere()
    await settle()
    const second = signInElsewhere()
    await settle()
    replies[1](new Response(null, { status: 401 }))
    await settle()
    replies[0](new Response(JSON.stringify(profile('kitchen')), { status: 200 }))
    await settle()
    first.close()
    second.close()

    expect(heldMove()).toBeNull()
    expect(goTo).not.toHaveBeenCalled()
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
