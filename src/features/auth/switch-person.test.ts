// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { switchPerson } from './switch-person'

const STAFF_ID = '0c7a2f4e-8d3b-4e7a-9f1c-2b5d6e8f0a13'
const SWITCH_PATH = '/api/v1/staff/auth/switch'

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
