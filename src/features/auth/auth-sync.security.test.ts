// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  announceAuthEvent,
  AUTH_EVENTS,
  AUTH_PING_KEY,
  createAuthSync,
  decide,
  dropHeldMove,
  fetchSessionCheck,
  hasUnsavedInput,
  heldMove,
  holdMove,
  isAuthEvent,
  RECHECK_MIN_MS,
  releaseHeld,
  subscribeHeld,
  type SessionCheck,
  type SyncDeps,
} from './auth-sync'
import { CONSOLE_ROUTE, DASHBOARD_ROUTE, LOGIN_ROUTE, PIN_NEW_ROUTE } from './routes'

type Sent = { name: string; data: unknown }

/**
 * A stand-in for BroadcastChannel: a message reaches every other open channel of the same name,
 * synchronously, which is enough to test what a tab sends and what another tab does with it.
 */
class FakeChannel {
  static open: FakeChannel[] = []
  static sent: Sent[] = []
  onmessage: ((event: { data: unknown }) => void) | null = null
  readonly name: string
  constructor(name: string) {
    this.name = name
    FakeChannel.open.push(this)
  }
  postMessage(data: unknown) {
    FakeChannel.sent.push({ name: this.name, data })
    for (const channel of FakeChannel.open) {
      if (channel !== this && channel.name === this.name) channel.onmessage?.({ data })
    }
  }
  close() {
    FakeChannel.open = FakeChannel.open.filter((channel) => channel !== this)
  }
}

function useFakeChannel() {
  vi.stubGlobal('BroadcastChannel', FakeChannel)
}

function deps(overrides: Partial<SyncDeps> = {}) {
  let path = LOGIN_ROUTE
  const navigate = vi.fn((to: string) => {
    path = to
  })
  const built: SyncDeps = {
    checkSession: vi.fn(async (): Promise<SessionCheck> => ({ kind: 'out' })),
    currentPath: () => path,
    navigate,
    revalidate: vi.fn(),
    unsaved: () => false,
    hold: vi.fn(),
    now: () => 0,
    ...overrides,
  }
  return { built, navigate, setPath: (next: string) => (path = next) }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const SESSION_BODY = {
  user: { id: 'u-1', email: 'encargado@example.com', displayName: 'Encargado Test' },
  staff: { id: 's-1', venueId: 'v-1', role: 'encargado' },
  staff_id: 's-1',
  permissions: [],
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Encargado Test',
  role: 'encargado',
}

beforeEach(() => {
  FakeChannel.open = []
  FakeChannel.sent = []
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('[SEC] REQ-SYNC: the events that cross tabs', () => {
  it('names exactly the six events the sign-in flows send', () => {
    expect(AUTH_EVENTS).toEqual([
      'login',
      'logout',
      'device-forgotten',
      'session-expired',
      'pin-changed',
      'password-reset',
    ])
  })

  it('accepts each named event and refuses anything else', () => {
    for (const type of AUTH_EVENTS) expect(isAuthEvent(type)).toBe(true)
    for (const value of [
      'logged-in',
      'ack',
      '',
      'constructor',
      '__proto__',
      'LOGIN',
      42,
      null,
      undefined,
      {},
    ]) {
      expect(isAuthEvent(value)).toBe(false)
    }
  })
})

describe('[SEC] REQ-SYNC: what a tab sends', () => {
  it('sends the event name and nothing else', () => {
    useFakeChannel()

    announceAuthEvent('login')

    expect(FakeChannel.sent).toEqual([{ name: 'bp-auth', data: { type: 'login' } }])
  })

  it('falls back to a ping in local storage that holds only the name and a time', () => {
    vi.stubGlobal('BroadcastChannel', undefined)

    announceAuthEvent('logout')

    const ping = JSON.parse(localStorage.getItem(AUTH_PING_KEY) ?? 'null')
    expect(Object.keys(ping).sort()).toEqual(['at', 'type'])
    expect(ping.type).toBe('logout')
    expect(typeof ping.at).toBe('number')
  })
})

describe('[SEC] REQ-ROUTE: deciding where a tab goes', () => {
  it('sends a signed-in visitor on a public page to the home for their role', () => {
    const session: SessionCheck = { kind: 'in', role: 'encargado' }
    expect(decide(session, LOGIN_ROUTE)).toEqual({ to: DASHBOARD_ROUTE })
    expect(decide({ kind: 'in', role: 'kitchen' }, LOGIN_ROUTE)).toEqual({ to: DASHBOARD_ROUTE })
    expect(decide({ kind: 'in', role: 'floor' }, '/auth/magic')).toEqual({ to: DASHBOARD_ROUTE })
  })

  it('leaves a signed-in visitor where they are on a protected page', () => {
    expect(decide({ kind: 'in', role: 'encargado' }, DASHBOARD_ROUTE)).toBeNull()
    expect(decide({ kind: 'in', role: 'encargado' }, PIN_NEW_ROUTE)).toBeNull()
  })

  it('sends a signed-out visitor on a protected page to the login, replacing it', () => {
    expect(decide({ kind: 'out' }, DASHBOARD_ROUTE)).toEqual({ to: LOGIN_ROUTE })
    expect(decide({ kind: 'out' }, CONSOLE_ROUTE)).toEqual({ to: LOGIN_ROUTE })
  })

  it('asks the login page to load again when a signed-out visitor is already on a public page', () => {
    expect(decide({ kind: 'out' }, LOGIN_ROUTE)).toEqual({ revalidate: true })
  })

  it('reads an encoded path the same way the router does', () => {
    expect(decide({ kind: 'out' }, '/%64ashboard')).toEqual({ to: LOGIN_ROUTE })
    expect(decide({ kind: 'out' }, '/dashboard%2F')).toEqual({ to: LOGIN_ROUTE })
  })

  it('does not fail on a path that is not valid encoding, and reads it as the path it is', () => {
    expect(() => decide({ kind: 'out' }, '/%E0%A4%A')).not.toThrow()
    expect(decide({ kind: 'out' }, '/%E0%A4%A')).toBeNull()
  })

  it('reads a path the router matches whatever its case or trailing slash', () => {
    expect(decide({ kind: 'out' }, '/Dashboard/')).toEqual({ to: LOGIN_ROUTE })
    expect(decide({ kind: 'in', role: 'encargado' }, '/CONSOLE/')).toBeNull()
  })

  it('leaves a magic-link or reset page alone: reloading its loader would lose the token it took', () => {
    expect(decide({ kind: 'out' }, '/auth/magic')).toBeNull()
    expect(decide({ kind: 'out' }, '/auth/reset')).toBeNull()
  })

  it('opens the login with the no-access notice for a 403, wherever the visitor is', () => {
    const noAccess = { to: LOGIN_ROUTE, state: { noAccess: true } }
    expect(decide({ kind: 'no-access' }, DASHBOARD_ROUTE)).toEqual(noAccess)
    expect(decide({ kind: 'no-access' }, LOGIN_ROUTE)).toEqual(noAccess)
  })

  it('does nothing when the answer is unknown', () => {
    expect(decide({ kind: 'unknown' }, DASHBOARD_ROUTE)).toBeNull()
    expect(decide({ kind: 'unknown' }, LOGIN_ROUTE)).toBeNull()
  })
})

describe('[SEC] REQ-SYNC: the auth sync of one tab', () => {
  it('checks the session once for an event and routes on the answer', async () => {
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
    })
    const sync = createAuthSync(built)

    await sync.handleEvent('login')

    expect(built.checkSession).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true })
  })

  it('navigates once when two events arrive for one sign-in', async () => {
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
    })
    const sync = createAuthSync(built)

    await sync.handleEvent('login')
    await sync.handleEvent('login')

    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it('stays put on a protected page when the visitor is still signed in', async () => {
    const { built, navigate, setPath } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
    })
    setPath(DASHBOARD_ROUTE)

    await createAuthSync(built).handleEvent('login')

    expect(navigate).not.toHaveBeenCalled()
    expect(built.revalidate).not.toHaveBeenCalled()
  })

  it('changes nothing when the check fails, so an interrupted check never moves the visitor', async () => {
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => ({ kind: 'unknown' }) as SessionCheck),
    })

    await createAuthSync(built).handleEvent('login')

    expect(navigate).not.toHaveBeenCalled()
    expect(built.revalidate).not.toHaveBeenCalled()
  })

  it('drops an answer that arrives after the tab was stopped while the check was in flight', async () => {
    let answer: (value: SessionCheck) => void = () => {}
    const { built, navigate } = deps({
      checkSession: vi.fn(() => new Promise<SessionCheck>((resolve) => (answer = resolve))),
    })
    const sync = createAuthSync(built)

    const pending = sync.handleEvent('login')
    sync.stop()
    answer({ kind: 'in', role: 'encargado' })
    await pending

    expect(navigate).not.toHaveBeenCalled()
  })

  it('holds the move behind the banner while the tab has unsaved input', async () => {
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
      unsaved: () => true,
    })

    await createAuthSync(built).handleEvent('login')

    expect(navigate).not.toHaveBeenCalled()
    expect(built.hold).toHaveBeenCalledTimes(1)
    const resume = vi.mocked(built.hold).mock.calls[0][0]
    resume()
    expect(navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true })
  })

  it('revalidates the login page at once, with no banner, when a signed-out check arrives with unsaved input', async () => {
    const { built, navigate } = deps({ unsaved: () => true })

    await createAuthSync(built).handleEvent('login')

    expect(built.hold).not.toHaveBeenCalled()
    expect(built.revalidate).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not hold a signed-out answer on return, even with unsaved input', async () => {
    const { built } = deps({ unsaved: () => true })

    await createAuthSync(built).handleReturn()

    expect(built.hold).not.toHaveBeenCalled()
    expect(built.revalidate).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a plain email', 'visitor@example.com'],
    ['hostile markup', '"><img src=x onerror="alert(1)">'],
  ])(
    'keeps the login page without a banner when a failed sign-in left %s in the email field',
    async (_label, typed) => {
      const field = document.createElement('input')
      field.type = 'email'
      field.value = typed
      document.body.append(field)
      try {
        const { built, navigate } = deps({ unsaved: () => hasUnsavedInput() })

        await createAuthSync(built).handleEvent('login')

        expect(built.hold).not.toHaveBeenCalled()
        expect(built.revalidate).toHaveBeenCalledTimes(1)
        expect(navigate).not.toHaveBeenCalled()
      } finally {
        field.remove()
      }
    },
  )

  it('runs a signed-out move at once on a protected page, even with unsaved input', async () => {
    const { built, navigate, setPath } = deps({ unsaved: () => true })
    setPath(DASHBOARD_ROUTE)

    await createAuthSync(built).handleEvent('login')

    expect(built.hold).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith(LOGIN_ROUTE, { replace: true })
  })

  it('drops a held sign-in move when a later check finds the visitor signed out', async () => {
    let answer: SessionCheck = { kind: 'in', role: 'encargado' }
    const { built } = deps({
      checkSession: vi.fn(async () => answer),
      unsaved: () => true,
      hold: holdMove,
    })
    const sync = createAuthSync(built)

    try {
      await sync.handleEvent('login')
      expect(heldMove()).not.toBeNull()

      answer = { kind: 'out' }
      await sync.handleEvent('login')

      expect(heldMove()).toBeNull()
      expect(built.revalidate).toHaveBeenCalledTimes(1)
    } finally {
      releaseHeld()
    }
  })

  it('does not hold or move for a PIN change made elsewhere while the visitor stays signed in', async () => {
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
      unsaved: () => true,
    })

    await createAuthSync(built).handleEvent('pin-changed')

    expect(built.hold).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('drops a held sign-in move when the visitor is signed out on a public page', async () => {
    let answer: SessionCheck = { kind: 'in', role: 'encargado' }
    const { built, setPath } = deps({
      checkSession: vi.fn(async () => answer),
      unsaved: () => true,
      hold: holdMove,
    })
    const sync = createAuthSync(built)

    try {
      await sync.handleEvent('login')
      expect(heldMove()).not.toBeNull()

      setPath('/auth/magic')
      answer = { kind: 'out' }
      await sync.handleEvent('login')

      expect(heldMove()).toBeNull()
    } finally {
      releaseHeld()
    }
  })

  it('drops a held sign-in move when the visitor is already signed in on a protected page', async () => {
    const { built, navigate, setPath } = deps({
      checkSession: vi.fn(async () => ({ kind: 'in', role: 'encargado' }) as SessionCheck),
      unsaved: () => true,
      hold: holdMove,
    })
    const sync = createAuthSync(built)

    try {
      await sync.handleEvent('login')
      expect(heldMove()).not.toBeNull()

      setPath(DASHBOARD_ROUTE)
      await sync.handleEvent('login')

      expect(heldMove()).toBeNull()
      expect(navigate).not.toHaveBeenCalled()
    } finally {
      releaseHeld()
    }
  })

  it('re-checks on focus or visibility at most once every five seconds', async () => {
    let now = 0
    const { built } = deps({ now: () => now })
    const sync = createAuthSync(built)

    await sync.handleReturn()
    now = RECHECK_MIN_MS - 1
    await sync.handleReturn()
    now = RECHECK_MIN_MS
    await sync.handleReturn()

    expect(built.checkSession).toHaveBeenCalledTimes(2)
  })

  it('applies only the newest answer when an older check arrives late', async () => {
    const answers: Array<(value: SessionCheck) => void> = []
    const { built, navigate } = deps({
      checkSession: vi.fn(() => new Promise<SessionCheck>((resolve) => answers.push(resolve))),
    })
    const sync = createAuthSync(built)

    const older = sync.handleEvent('login')
    const newer = sync.handleEvent('login')
    answers[1]({ kind: 'out' })
    answers[0]({ kind: 'in', role: 'encargado' })
    await Promise.all([older, newer])

    expect(navigate).not.toHaveBeenCalled()
  })

  it('keeps a sign-in pending when a newer check, for a PIN change, supersedes it', async () => {
    const answers: Array<(value: SessionCheck) => void> = []
    const { built, navigate } = deps({
      checkSession: vi.fn(() => new Promise<SessionCheck>((resolve) => answers.push(resolve))),
    })
    const sync = createAuthSync(built)

    const login = sync.handleEvent('login')
    const pinChange = sync.handleEvent('pin-changed')
    answers[1]({ kind: 'in', role: 'encargado' })
    answers[0]({ kind: 'in', role: 'encargado' })
    await Promise.all([login, pinChange])

    expect(navigate).toHaveBeenCalledWith(DASHBOARD_ROUTE, { replace: true })
  })

  it('keeps a held sign-in move when a later check cannot be completed', async () => {
    let answer: SessionCheck = { kind: 'in', role: 'encargado' }
    const { built } = deps({
      checkSession: vi.fn(async () => answer),
      unsaved: () => true,
      hold: holdMove,
    })
    const sync = createAuthSync(built)

    try {
      await sync.handleEvent('login')
      answer = { kind: 'unknown' }
      await sync.handleEvent('login')

      expect(heldMove()).not.toBeNull()
    } finally {
      releaseHeld()
    }
  })

  it('drops a held sign-in move and opens the login with the no-access notice when a later check is a 403', async () => {
    let answer: SessionCheck = { kind: 'in', role: 'encargado' }
    const { built, navigate } = deps({
      checkSession: vi.fn(async () => answer),
      unsaved: () => true,
      hold: holdMove,
    })
    const sync = createAuthSync(built)

    try {
      await sync.handleEvent('login')
      answer = { kind: 'no-access' }
      await sync.handleEvent('login')

      expect(heldMove()).toBeNull()
      expect(navigate).toHaveBeenCalledWith(LOGIN_ROUTE, {
        replace: true,
        state: { noAccess: true },
      })
    } finally {
      releaseHeld()
    }
  })

  it('does not run a check after it was stopped', async () => {
    const { built } = deps()
    const sync = createAuthSync(built)

    sync.stop()
    await sync.handleReturn()
    await sync.handleEvent('login')

    expect(built.checkSession).not.toHaveBeenCalled()
  })
})

describe('[SEC] REQ-SESSION: each session check asks the API afresh', () => {
  it('asks the API afresh for two checks that overlap, so neither reuses the other answer', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(SESSION_BODY))
    vi.stubGlobal('fetch', fetchMock)

    const [first, second] = await Promise.all([fetchSessionCheck(), fetchSessionCheck()])

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(first).toEqual({ kind: 'in', role: 'encargado' })
    expect(second).toEqual(first)
  })

  it('reads 401 as signed out, 403 as no access, and a network failure as unknown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 401 })),
    )
    expect(await fetchSessionCheck()).toEqual({ kind: 'out' })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 403 })),
    )
    expect(await fetchSessionCheck()).toEqual({ kind: 'no-access' })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 503 })),
    )
    expect(await fetchSessionCheck()).toEqual({ kind: 'unknown' })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    expect(await fetchSessionCheck()).toEqual({ kind: 'unknown' })
  })

  it('treats a 200 without a readable profile as unknown, never as signed in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ staff: { role: 42 } })),
    )

    expect(await fetchSessionCheck()).toEqual({ kind: 'unknown' })
  })
})

describe('[SEC] REQ-INPUT: the unsaved input check', () => {
  function formWith(markup: string) {
    const root = document.createElement('form')
    root.innerHTML = markup
    return root
  }

  it('is false for an empty form', () => {
    expect(hasUnsavedInput(formWith('<input type="email"><input type="password">'))).toBe(false)
  })

  it('is true for a text field, email, password or textarea with something typed', () => {
    expect(hasUnsavedInput(formWith('<input type="email" value="ana@praza.es">'))).toBe(true)
    expect(hasUnsavedInput(formWith('<input type="password" value="x">'))).toBe(true)
    expect(hasUnsavedInput(formWith('<textarea>nota</textarea>'))).toBe(true)
  })

  it('ignores buttons, checkboxes, radios and hidden fields, whatever their value', () => {
    const markup =
      '<input type="checkbox" checked value="on"><input type="radio" checked value="a">' +
      '<input type="hidden" value="token-like"><input type="submit" value="Enviar">' +
      '<input type="reset" value="Borrar"><input type="button" value="Ok">'

    expect(hasUnsavedInput(formWith(markup))).toBe(false)
  })

  it('is true for a hostile value typed into a field, and never runs it', () => {
    const root = formWith('<input type="text">')
    const field = root.querySelector('input') as HTMLInputElement
    field.value = '<img src=x onerror="window.pwned=1">\'";--'

    expect(hasUnsavedInput(root)).toBe(true)
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined()
  })
})

describe('[SEC] REQ-STORAGE: a browser that refuses storage', () => {
  it('still sends nothing and does not fail when the ping cannot be written', () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })

    expect(() => announceAuthEvent('login')).not.toThrow()
  })
})

describe('[SEC] REQ-SYNC: the held move', () => {
  it('tells subscribers when a move is held, and hands it over once', () => {
    const resume = vi.fn()
    const listener = vi.fn()
    const unsubscribe = subscribeHeld(listener)

    holdMove(resume)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(heldMove()).toBe(resume)

    expect(releaseHeld()).toBe(resume)
    expect(releaseHeld()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })

  it('drops a held move without running it', () => {
    const resume = vi.fn()
    holdMove(resume)

    dropHeldMove()

    expect(resume).not.toHaveBeenCalled()
    expect(heldMove()).toBeNull()
  })
})
