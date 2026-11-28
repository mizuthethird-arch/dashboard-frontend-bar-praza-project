import { describe, expect, it } from 'vitest'
import { UNAVAILABLE_MESSAGE } from './api'
import { detailsLanding, keepsPassword, landingFor } from './invite-flow'
import { passwordReasonMessage } from './invite-messages'
import { RATE_LIMIT_LINK_MESSAGE, SERVER_ERROR_MESSAGE } from './magic-link'
import { pinReasonMessage } from './pin-set'

const SESSION = {
  user: { id: 'user-1', email: 'iria@praza.es', displayName: 'Iria Pereira' },
  staff: { id: 'staff-1', venueId: 'venue-1', role: 'floor' },
}

describe('keepsPassword', () => {
  it('keeps the password when the PIN is refused, so the PIN can be retried', () => {
    expect(keepsPassword({ ok: false, kind: 'weak', field: 'pin', reasons: ['sequential'] })).toBe(
      true,
    )
  })

  it.each([
    ['rate-limited', 'rate-limited'],
    ['a failed connection', 'network'],
    ['a server failure', 'server'],
  ] as const)('keeps the password after %s', (_label, kind) => {
    expect(keepsPassword({ ok: false, kind })).toBe(true)
  })

  it('drops the password when the password itself is refused', () => {
    expect(
      keepsPassword({ ok: false, kind: 'weak', field: 'password', reasons: ['too_common'] }),
    ).toBe(false)
  })

  it.each([['invalid'], ['expired'], ['no-access']] as const)(
    'drops the password once the link or the account is refused as %s',
    (kind) => {
      expect(keepsPassword({ ok: false, kind })).toBe(false)
    },
  )

  it('drops the password after success', () => {
    expect(keepsPassword({ ok: true, session: SESSION })).toBe(false)
  })
})

describe('landingFor', () => {
  it('lands a success on the success step with the visitor name', () => {
    expect(landingFor({ ok: true, session: SESSION })).toEqual({
      to: 'success',
      displayName: 'Iria Pereira',
    })
  })

  it('keeps the PIN step with the sentence for each PIN reason code', () => {
    expect(
      landingFor({ ok: false, kind: 'weak', field: 'pin', reasons: ['sequential', 'common'] }),
    ).toEqual({
      to: 'pin',
      reasons: [pinReasonMessage('sequential'), pinReasonMessage('common')],
    })
  })

  it('gives the generic sentence for a PIN reason code it does not know', () => {
    expect(landingFor({ ok: false, kind: 'weak', field: 'pin', reasons: ['made_up'] })).toEqual({
      to: 'pin',
      reasons: ['El PIN no es válido.'],
    })
  })

  it('returns to the password step with the sentence for each password reason code', () => {
    expect(
      landingFor({ ok: false, kind: 'weak', field: 'password', reasons: ['too_short', 'made_up'] }),
    ).toEqual({
      to: 'password',
      reasons: [passwordReasonMessage('too_short'), passwordReasonMessage('made_up')],
    })
  })

  it.each([
    ['rate-limited', RATE_LIMIT_LINK_MESSAGE],
    ['network', UNAVAILABLE_MESSAGE],
    ['server', SERVER_ERROR_MESSAGE],
  ] as const)('shows a toast on the PIN step for %s', (kind, message) => {
    expect(landingFor({ ok: false, kind })).toEqual({ to: 'pin-toast', message })
  })

  it('closes the flow as expired for an expired link', () => {
    expect(landingFor({ ok: false, kind: 'expired' })).toEqual({ to: 'closed', screen: 'expired' })
  })

  it('closes the flow as no-access for an account without panel access', () => {
    expect(landingFor({ ok: false, kind: 'no-access' })).toEqual({
      to: 'closed',
      screen: 'no-access',
    })
  })

  it('closes the flow as invalid for an invalid link', () => {
    expect(landingFor({ ok: false, kind: 'invalid' })).toEqual({ to: 'closed', screen: 'invalid' })
  })
})

describe('detailsLanding', () => {
  const DETAILS = {
    state: 'open',
    displayName: 'Iria Pereira',
    email: 'iria@praza.es',
    roleName: 'Sala y barra',
    invitedByName: 'Marta R.',
    sentAt: '2026-11-21T20:00:00.000Z',
    expiresAt: '2026-11-23T20:00:00.000Z',
  } as const

  it('opens the name step for an open invitation', () => {
    expect(detailsLanding({ ok: true, details: DETAILS })).toEqual({
      to: 'name',
      details: DETAILS,
    })
  })

  it.each([['expired'], ['used']] as const)(
    'shows the expired screen with the details for a %s invitation',
    (state) => {
      expect(detailsLanding({ ok: true, details: { ...DETAILS, state } })).toEqual({
        to: 'expired',
        details: { ...DETAILS, state },
      })
    },
  )

  it('closes as invalid for an invalid link', () => {
    expect(detailsLanding({ ok: false, kind: 'invalid' })).toEqual({
      to: 'closed',
      screen: 'invalid',
    })
  })

  it.each([
    ['rate-limited', RATE_LIMIT_LINK_MESSAGE],
    ['network', UNAVAILABLE_MESSAGE],
    ['server', SERVER_ERROR_MESSAGE],
  ] as const)('shows the fixed message for %s', (kind, message) => {
    expect(detailsLanding({ ok: false, kind })).toEqual({ to: 'unavailable', message })
  })
})
