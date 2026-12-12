// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptInvite,
  INVITE_ACCEPT_PATH,
  INVITE_MIN_PASSWORD_LENGTH,
  isInviteDisplayName,
  isInviteToken,
} from './invite-accept'

const TOKEN = 'a'.repeat(43)
const PASSWORD = 'Pulpo-a-feira-2026'
const PIN = '1357'
const NAME = 'Iria Pereira'

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const LOGIN_BODY = {
  user: { id: 'user-1', email: 'iria@praza.es', displayName: 'Iria Pereira' },
  staff: { id: 'staff-1', venueId: 'venue-1', role: 'floor' },
  staff_id: 'staff-1',
  role_name: 'Encargado',
  has_pin: true,
  display_name: 'Iria Pereira',
  role: 'floor',
  permissions: ['orders:read'],
  expires_at: '2026-11-28T20:00:00.000Z',
}

function answer(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response
    return response.clone()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const accept = () => acceptInvite({ token: TOKEN, password: PASSWORD, pin: PIN, displayName: NAME })

beforeEach(() => {
  document.cookie = 'bp_csrf=test-csrf; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isInviteToken', () => {
  it('accepts exactly 43 URL-safe characters, the shape the API issues', () => {
    expect(isInviteToken('A'.repeat(43))).toBe(true)
    expect(isInviteToken(`${'a'.repeat(20)}-_${'0'.repeat(21)}`)).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['one character short', 'a'.repeat(42)],
    ['one character long', 'a'.repeat(44)],
    ['padded base64', `${'a'.repeat(42)}=`],
    ['standard base64 characters', `${'a'.repeat(42)}+`],
    ['a path separator', `${'a'.repeat(42)}/`],
    ['whitespace', ` ${'a'.repeat(42)}`],
    ['markup', `<script>${'a'.repeat(32)}`],
  ])('rejects a token that is %s', (_label, value) => {
    expect(isInviteToken(value)).toBe(false)
  })

  it('states the minimum password length the screen enforces', () => {
    expect(INVITE_MIN_PASSWORD_LENGTH).toBe(8)
  })
})

describe('isInviteDisplayName', () => {
  it('accepts a name of 1 to 80 characters', () => {
    expect(isInviteDisplayName('I')).toBe(true)
    expect(isInviteDisplayName('a'.repeat(80))).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['81 characters', 'a'.repeat(81)],
  ])('rejects a name that is %s', (_label, value) => {
    expect(isInviteDisplayName(value)).toBe(false)
  })

  it('accepts markup as text: the page escapes it, so the length is the only rule', () => {
    expect(isInviteDisplayName('<b>Iria</b>')).toBe(true)
  })
})

describe('acceptInvite request', () => {
  it('posts the token, password, pin and display name as JSON with the CSRF header', async () => {
    const fetchMock = answer(json(200, LOGIN_BODY))
    await accept()

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(new RegExp(`${INVITE_ACCEPT_PATH}$`))
    expect(String(url)).toBe('/api/v1/staff/auth/invite/accept')
    expect(init?.method).toBe('POST')
    expect(init?.credentials).toBe('include')
    expect(init?.headers).toMatchObject({ 'X-CSRF-Token': 'test-csrf' })
    expect(JSON.parse(String(init?.body))).toEqual({
      token: TOKEN,
      password: PASSWORD,
      pin: PIN,
      display_name: NAME,
    })
  })
})

describe('acceptInvite outcomes', () => {
  it('returns the staff session on 200', async () => {
    answer(json(200, LOGIN_BODY))
    expect(await accept()).toEqual({
      ok: true,
      session: {
        user: { id: 'user-1', email: 'iria@praza.es', displayName: 'Iria Pereira' },
        staff: { id: 'staff-1', venueId: 'venue-1', role: 'floor' },
      },
    })
  })

  it('reports a 200 whose body is not a session as a server failure', async () => {
    answer(json(200, { unexpected: true }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 200 with no body as a server failure', async () => {
    answer(new Response('not json', { status: 200 }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports invalid_link as an invalid link', async () => {
    answer(json(400, { error: { code: 'invalid_link', message: 'Link is not valid' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'invalid' })
  })

  it('reports link_expired as an expired link', async () => {
    answer(json(410, { error: { code: 'link_expired', message: 'Link expired or already used' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'expired' })
  })

  it('reports no_panel_access as a refusal of the account', async () => {
    answer(json(403, { error: { code: 'no_panel_access', message: 'No access' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'no-access' })
  })

  it('reports a CSRF refusal as a server failure, not as a missing panel access', async () => {
    answer(json(403, { error: { code: 'csrf', message: 'Request blocked' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports weak_password with its reason codes, dropping anything that is not text', async () => {
    answer(
      json(422, {
        error: {
          code: 'weak_password',
          message: 'Password does not meet the rules',
          reasons: ['too_common', 42, 'same_as_email', null],
        },
      }),
    )
    expect(await accept()).toEqual({
      ok: false,
      kind: 'weak',
      field: 'password',
      reasons: ['too_common', 'same_as_email'],
    })
  })

  it('reports weak_password without reason codes as weak with none', async () => {
    answer(
      json(422, { error: { code: 'weak_password', message: 'Password does not meet the rules' } }),
    )
    expect(await accept()).toEqual({ ok: false, kind: 'weak', field: 'password', reasons: [] })
  })

  it('reports weak_pin with its reason codes', async () => {
    answer(
      json(422, {
        error: {
          code: 'weak_pin',
          message: 'PIN does not meet the rules',
          reasons: ['sequential'],
        },
      }),
    )
    expect(await accept()).toEqual({
      ok: false,
      kind: 'weak',
      field: 'pin',
      reasons: ['sequential'],
    })
  })

  it('reports a 422 without a known code as a server failure', async () => {
    answer(json(422, { error: { code: 'something_else' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 422 whose body is not JSON as a server failure', async () => {
    answer(new Response('<html>', { status: 422 }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports 429 as rate limited', async () => {
    answer(json(429, { error: { code: 'rate_limited', message: 'Too many requests' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'rate-limited' })
  })

  it('reports a validation_error as a server failure, not as a link problem', async () => {
    answer(json(400, { error: { code: 'validation_error', message: 'send token' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 500 as a server failure', async () => {
    answer(json(500, { error: { code: 'internal', message: 'boom' } }))
    expect(await accept()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a network failure as a network failure', async () => {
    answer(new TypeError('Failed to fetch'))
    expect(await accept()).toEqual({ ok: false, kind: 'network' })
  })

  it('reports a timeout as a network failure', async () => {
    answer(new DOMException('timed out', 'TimeoutError'))
    expect(await accept()).toEqual({ ok: false, kind: 'network' })
  })
})
