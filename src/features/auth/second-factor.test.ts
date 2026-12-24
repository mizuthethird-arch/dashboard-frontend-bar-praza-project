// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ok, refused, stubPanelApi } from '../../test/panel-api'
import {
  NEEDS_FACTOR,
  SESSION,
  SETUP,
  STATE,
  VERIFY,
  resetBrowser,
} from '../../test/second-factor-harness'
import { login } from './api'
import { finishGoogleSignIn } from './google-callback'
import { verifyMagicCode, verifyMagicLink } from './magic-link'
import { loadSecondFactor, sendSecondFactor } from './second-factor'

const LOGIN = 'POST /api/v1/staff/auth/login'
const LINK = 'POST /api/v1/staff/auth/magic-link/verify'
const GOOGLE = 'POST /api/v1/auth/google'
const NO_PANEL = refused(403, 'no_panel_access')
const google = () =>
  finishGoogleSignIn(
    { code: 'code-1', state: 'state-1', providerError: null },
    { state: 'state-1', nonce: 'nonce-1', verifier: 'v'.repeat(43) },
  )

afterEach(resetBrowser)

describe('a first step that asks for the second factor', () => {
  it.each([
    ['the mail link', LINK, () => verifyMagicLink('abc123')],
    ['the mail code', LINK, () => verifyMagicCode('ana@praza.es', '123456')],
    ['Google', GOOGLE, google],
  ])('is not taken as no access after %s', async (_name, route, signIn) => {
    const { routes } = stubPanelApi({ [route]: NEEDS_FACTOR })
    expect(await signIn()).toEqual({ ok: false, kind: 'second-factor' })
    routes[route] = NO_PANEL
    expect(await signIn()).toEqual({ ok: false, kind: 'no-access' })
    routes[route] = { status: 403 }
    expect(await signIn()).toEqual({ ok: false, kind: 'no-access' })
  })

  it('is not taken as a refusal after the password', async () => {
    const { routes } = stubPanelApi({ [LOGIN]: NEEDS_FACTOR })
    const answer = await login('ana@praza.es', 'a-long-password')
    expect(answer).toMatchObject({ ok: false, message: '', secondStep: true })
    expect(answer).not.toHaveProperty('invalidInput')
    routes[LOGIN] = NO_PANEL
    expect(await login('ana@praza.es', 'a-long-password')).not.toHaveProperty('secondStep')
  })
})

describe('loadSecondFactor', () => {
  it('reads the step and the methods', async () => {
    stubPanelApi({ [STATE]: ok(SETUP) })
    expect(await loadSecondFactor()).toEqual({ ok: true, ...SETUP })
  })

  it.each([
    ['signed-out', refused(401, 'unauthorized')],
    ['unavailable', refused(500, 'internal')],
    ['unavailable', ok({ step: 'other', methods: [] })],
    ['unavailable', ok({ step: 'verify', methods: 'totp' })],
    ['unavailable', ok({})],
  ])('says %s', async (kind, answer) => {
    stubPanelApi({ [STATE]: answer })
    expect(await loadSecondFactor()).toEqual({ ok: false, kind })
  })

  it('says unavailable without a network', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await loadSecondFactor()).toEqual({ ok: false, kind: 'unavailable' })
  })
})

describe('sendSecondFactor', () => {
  it.each([{ code: '123456' }, { recovery_code: 'AAAAA-BBBBB' }])('sends %o', async (factor) => {
    const { sent } = stubPanelApi({ [VERIFY]: ok(SESSION) })
    expect(await sendSecondFactor(factor)).toEqual({ ok: true })
    expect(sent(VERIFY)).toEqual([factor])
  })

  it.each([
    ['invalid-code', refused(401, 'invalid_code')],
    ['signed-out', refused(401, 'unauthorized')],
    ['rate-limited', refused(429, 'rate_limited')],
    ['unavailable', refused(500, 'internal')],
  ])('says %s', async (kind, answer) => {
    stubPanelApi({ [VERIFY]: answer })
    expect(await sendSecondFactor({ code: '123456' })).toEqual({ ok: false, kind })
  })
})
