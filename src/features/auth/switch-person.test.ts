// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadPeople, switchPerson } from './switch-person'

const STAFF_ID = '0c7a2f4e-8d3b-4e7a-9f1c-2b5d6e8f0a13'
const SWITCH_PATH = '/api/v1/staff/auth/switch'
const PEOPLE_PATH = '/api/v1/staff/auth/people'
const OTHER_ID = '5e1d0a6b-3c2f-4b8e-8a7d-9f0e1c2b3a48'

const json = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })

function answerWith(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('switchPerson request', () => {
  it('posts the staff id and the PIN as JSON with the CSRF header and cookies', async () => {
    const fetchMock = answerWith(json(200, {}))

    await switchPerson(STAFF_ID, '2468')

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(SWITCH_PATH)
    expect(init?.method).toBe('POST')
    expect(init?.credentials).toBe('include')
    expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('test-csrf')
    expect(JSON.parse(String(init?.body))).toEqual({ staff_id: STAFF_ID, pin: '2468' })
  })

  it.each([
    ['not-a-uuid', '2468'],
    [STAFF_ID, '12a4'],
    [STAFF_ID, '123'],
    [STAFF_ID, '123456789'],
  ])('sends nothing for staff id %s and PIN %s and fails', async (staffId, pin) => {
    const fetchMock = answerWith(json(200, {}))

    expect(await switchPerson(staffId, pin)).toEqual({ ok: false, kind: 'failed' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('switchPerson answers', () => {
  it('is ok on 200', async () => {
    answerWith(json(200, { staff_id: STAFF_ID }))

    expect(await switchPerson(STAFF_ID, '2468')).toEqual({ ok: true })
  })

  it('reads a wrong PIN with the attempts left', async () => {
    answerWith(json(401, { error: { code: 'wrong_pin', message: 'Wrong PIN', attempts_left: 2 } }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({
      ok: false,
      kind: 'wrong',
      attemptsLeft: 2,
    })
  })

  it('reads a wrong PIN with no attempts count as null when the person has no PIN', async () => {
    answerWith(json(401, { error: { code: 'wrong_pin', message: 'Wrong PIN' } }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({
      ok: false,
      kind: 'wrong',
      attemptsLeft: null,
    })
  })

  it.each(['2', -1, 1.5, null, { n: 2 }])(
    'drops an attempts count that is not a whole number: %j',
    async (attempts) => {
      answerWith(
        json(401, { error: { code: 'wrong_pin', message: 'Wrong PIN', attempts_left: attempts } }),
      )

      expect(await switchPerson(STAFF_ID, '1111')).toEqual({
        ok: false,
        kind: 'wrong',
        attemptsLeft: null,
      })
    },
  )

  it('reads a lock with its end time', async () => {
    answerWith(
      json(423, {
        error: {
          code: 'locked',
          message: 'PIN temporarily locked',
          locked_until: '2026-11-29T21:17:00.000Z',
        },
      }),
    )

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({
      ok: false,
      kind: 'locked',
      lockedUntil: new Date('2026-11-29T21:17:00.000Z'),
    })
  })

  it.each([undefined, 'soon'])('reads a lock with no usable end time %s as null', async (until) => {
    answerWith(json(423, { error: { code: 'locked', message: 'locked', locked_until: until } }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({
      ok: false,
      kind: 'locked',
      lockedUntil: null,
    })
  })

  it.each([
    ['30', 30],
    ['0', 60],
    ['999999', 3600],
  ])('reads Retry-After %s as %i seconds on a rate limit', async (header, seconds) => {
    answerWith(json(429, undefined, { 'Retry-After': header }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({
      ok: false,
      kind: 'rate-limited',
      retryAfterSeconds: seconds,
    })
  })

  it('ends the session on 401 session_expired', async () => {
    answerWith(json(401, { error: { code: 'session_expired', message: 'Session expired' } }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'session-ended' })
  })

  it('ends the session on 401 with no readable body', async () => {
    answerWith(new Response('<html>', { status: 401 }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'session-ended' })
  })

  it('ends the session on 403 no_panel_access', async () => {
    answerWith(json(403, { error: { code: 'no_panel_access', message: 'No panel access' } }))

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'session-ended' })
  })

  it.each([
    ['a server error', () => json(500, { error: { code: 'internal', message: 'boom' } })],
    ['a refusal it does not know', () => json(400, { error: { code: 'validation_error' } })],
  ])('fails on %s', async (_label, answer) => {
    answerWith(answer())

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the API does not answer in time', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError')
      }),
    )

    expect(await switchPerson(STAFF_ID, '1111')).toEqual({ ok: false, kind: 'failed' })
  })
})

const person = (overrides: Record<string, unknown> = {}) => ({
  id: STAFF_ID,
  display_name: 'Iria',
  role_name: 'Sala y barra',
  is_self: true,
  ...overrides,
})

const PERSON = {
  id: STAFF_ID,
  displayName: 'Iria',
  roleName: 'Sala y barra',
  isSelf: true,
}

describe('loadPeople request', () => {
  it('gets the people with the cookies and no store cache', async () => {
    const fetchMock = answerWith(json(200, { people: [] }))

    await loadPeople()

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(PEOPLE_PATH)
    expect(init?.credentials).toBe('include')
    expect(init?.cache).toBe('no-store')
  })
})

describe('loadPeople answers', () => {
  it('reads each person with the name, the role and whether it is the signed-in person', async () => {
    answerWith(
      json(200, {
        people: [
          person(),
          person({ id: OTHER_ID, display_name: 'Uxía', role_name: 'Cocina', is_self: false }),
        ],
      }),
    )

    expect(await loadPeople()).toEqual({
      ok: true,
      people: [PERSON, { id: OTHER_ID, displayName: 'Uxía', roleName: 'Cocina', isSelf: false }],
    })
  })

  it('reads an empty list as no one else to pick', async () => {
    answerWith(json(200, { people: [] }))

    expect(await loadPeople()).toEqual({ ok: true, people: [] })
  })

  it('keeps only the fields the screen uses', async () => {
    answerWith(json(200, { people: [person({ email: 'iria@praza.es' })] }))

    const outcome = await loadPeople()

    expect(outcome).toEqual({ ok: true, people: [PERSON] })
    expect(JSON.stringify(outcome)).not.toContain('iria@praza.es')
  })

  it('keeps a name of exactly the longest length and a hostile name as plain text', async () => {
    const longest = 'A'.repeat(120)
    const hostile = '<img src=x onerror=alert(1)>'
    answerWith(
      json(200, {
        people: [
          person({ display_name: longest }),
          person({ id: OTHER_ID, display_name: hostile, is_self: false }),
        ],
      }),
    )

    const outcome = await loadPeople()

    expect(outcome).toEqual({
      ok: true,
      people: [
        { ...PERSON, displayName: longest },
        { id: OTHER_ID, displayName: hostile, roleName: 'Sala y barra', isSelf: false },
      ],
    })
  })

  it.each([
    ['no id', { id: undefined }],
    ['an id that is not a staff id', { id: 'staff-iria' }],
    ['an empty name', { display_name: '' }],
    ['a blank name', { display_name: '   ' }],
    ['a name that is not text', { display_name: 7 }],
    ['a name longer than 120 characters', { display_name: 'A'.repeat(121) }],
    ['no role', { role_name: undefined }],
    ['a role longer than 32 characters', { role_name: 'R'.repeat(33) }],
    ['a self flag that is not a boolean', { is_self: 'yes' }],
    ['a row that is not an object', 'Iria'],
  ])('fails the whole list when a row has %s', async (_label, change) => {
    const row = typeof change === 'string' ? change : { ...person(), ...change }
    answerWith(json(200, { people: [person({ id: OTHER_ID, is_self: false }), row] }))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the same person is listed twice', async () => {
    answerWith(json(200, { people: [person(), person()] }))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the list is longer than 100 people', async () => {
    const people = Array.from({ length: 101 }, (_, index) =>
      person({ id: `0c7a2f4e-8d3b-4e7a-9f1c-${String(index).padStart(12, '0')}` }),
    )
    answerWith(json(200, { people }))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it.each([
    ['no people key', {}],
    ['people that is not a list', { people: PERSON }],
    ['a body that is not an object', ['Iria']],
    ['a null body', null],
  ])('fails on %s', async (_label, body) => {
    answerWith(json(200, body))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the body is not JSON', async () => {
    answerWith(new Response('<html>', { status: 200 }))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it.each([401, 403])('ends the session on %i', async (status) => {
    answerWith(json(status, { error: { code: 'session_expired', message: 'Expired' } }))

    expect(await loadPeople()).toEqual({ ok: false, kind: 'session-ended' })
  })

  it.each([
    ['a server error', () => json(500, { error: { code: 'internal', message: 'boom' } })],
    ['a rate limit', () => json(429, undefined, { 'Retry-After': '30' })],
  ])('fails on %s', async (_label, answer) => {
    answerWith(answer())

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })

  it('fails when the API does not answer in time', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError')
      }),
    )

    expect(await loadPeople()).toEqual({ ok: false, kind: 'failed' })
  })
})
