// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { INVITE_DETAILS_PATH, loadInviteDetails } from './invite-details'

const TOKEN = 'a'.repeat(43)

const DETAILS = {
  state: 'open',
  display_name: 'Iria Pereira',
  email: 'iria@praza.es',
  role_name: 'Sala y barra',
  invited_by_name: 'Marta R.',
  sent_at: '2026-11-21T20:00:00.000Z',
  expires_at: '2026-11-23T20:00:00.000Z',
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

function answer(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response
    return response.clone()
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const load = () => loadInviteDetails(TOKEN)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadInviteDetails request', () => {
  it('posts the token as JSON to the details path with the CSRF header', async () => {
    const fetchMock = answer(json(200, DETAILS))
    await load()

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('/api/v1/staff/auth/invite/details')
    expect(INVITE_DETAILS_PATH).toBe('/invite/details')
    expect(init?.method).toBe('POST')
    expect(init?.credentials).toBe('include')
    expect(init?.headers).toMatchObject({ 'X-CSRF-Token': 'test-csrf' })
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN })
  })
})

describe('loadInviteDetails outcomes', () => {
  it('returns the details of an open invitation in the page shape', async () => {
    answer(json(200, DETAILS))
    expect(await load()).toEqual({
      ok: true,
      details: {
        state: 'open',
        displayName: 'Iria Pereira',
        email: 'iria@praza.es',
        roleName: 'Sala y barra',
        invitedByName: 'Marta R.',
        sentAt: '2026-11-21T20:00:00.000Z',
        expiresAt: '2026-11-23T20:00:00.000Z',
      },
    })
  })

  it.each([['expired'], ['used']] as const)(
    'returns a %s invitation as its state',
    async (state) => {
      answer(json(200, { ...DETAILS, state }))
      expect(await load()).toMatchObject({ ok: true, details: { state } })
    },
  )

  it('keeps a missing inviter as null', async () => {
    answer(json(200, { ...DETAILS, invited_by_name: null }))
    expect(await load()).toMatchObject({ ok: true, details: { invitedByName: null } })
  })

  it('keeps hostile text as plain text, unchanged, for the page to escape', async () => {
    const hostile = '<img src=x onerror=alert(1)>'
    answer(json(200, { ...DETAILS, display_name: hostile }))
    expect(await load()).toMatchObject({ ok: true, details: { displayName: hostile } })
  })

  it('reports invalid_link as an invalid link', async () => {
    answer(json(400, { error: { code: 'invalid_link', message: 'Link is not valid' } }))
    expect(await load()).toEqual({ ok: false, kind: 'invalid' })
  })

  it('reports 429 as rate limited', async () => {
    answer(json(429, { error: { code: 'rate_limited', message: 'Too many requests' } }))
    expect(await load()).toEqual({ ok: false, kind: 'rate-limited' })
  })

  it('reports a validation_error as a server failure, not as a link problem', async () => {
    answer(json(400, { error: { code: 'validation_error', message: 'send token' } }))
    expect(await load()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 500 as a server failure', async () => {
    answer(json(500, { error: { code: 'internal', message: 'boom' } }))
    expect(await load()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a 200 with no JSON body as a server failure', async () => {
    answer(new Response('not json', { status: 200 }))
    expect(await load()).toEqual({ ok: false, kind: 'server' })
  })

  it.each([
    ['an unknown state', { ...DETAILS, state: 'pending' }],
    ['no display name', { ...DETAILS, display_name: '' }],
    ['a display name that is not text', { ...DETAILS, display_name: 42 }],
    ['an email over 254 characters', { ...DETAILS, email: `${'a'.repeat(250)}@x.es` }],
    ['an inviter that is not text', { ...DETAILS, invited_by_name: 7 }],
    ['a sent date that is not a date', { ...DETAILS, sent_at: 'ayer' }],
    ['an expiry that is missing', { ...DETAILS, expires_at: undefined }],
  ])('reports a 200 with %s as a server failure', async (_label, body) => {
    answer(json(200, body))
    expect(await load()).toEqual({ ok: false, kind: 'server' })
  })

  it('reports a network failure as a network failure', async () => {
    answer(new TypeError('Failed to fetch'))
    expect(await load()).toEqual({ ok: false, kind: 'network' })
  })

  it('reports a timeout as a network failure', async () => {
    answer(new DOMException('timed out', 'TimeoutError'))
    expect(await load()).toEqual({ ok: false, kind: 'network' })
  })
})
