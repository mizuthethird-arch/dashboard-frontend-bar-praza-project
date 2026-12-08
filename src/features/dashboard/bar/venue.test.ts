// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  confirmPin,
  loadAudit,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
} from './venue'
import { AUDIT_ENTRY, PROFILE, SETTINGS } from '../../../test/bar-api'

function answer(status: number, body?: unknown, headers?: Record<string, string>) {
  const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status, headers }),
  )
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

afterEach(() => vi.unstubAllGlobals())

describe('reading the bar', () => {
  it('reads the profile, the settings and the audit log', async () => {
    answer(200, PROFILE)
    await expect(loadProfile()).resolves.toEqual(PROFILE)
    answer(200, SETTINGS)
    await expect(loadSettings()).resolves.toEqual(SETTINGS)
    const fetcher = answer(200, { entries: [AUDIT_ENTRY] })
    await expect(loadAudit()).resolves.toEqual([AUDIT_ENTRY])
    expect(fetcher.mock.calls[0][0]).toBe('/api/v1/venue/audit?limit=100')
  })

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [500, 'server'],
  ])('turns a %i into a %s error', async (status, kind) => {
    answer(status)
    await expect(loadProfile()).rejects.toMatchObject({ kind })
  })

  it.each([
    [loadProfile, {}],
    [loadProfile, { ...PROFILE, name: 3 }],
    [loadSettings, { ...SETTINGS, demo_mode: 'yes' }],
    [loadSettings, null],
    [loadAudit, {}],
    [loadAudit, { entries: [{ ...AUDIT_ENTRY, created_at: 'never' }] }],
    [loadAudit, { entries: [null] }],
    [loadAudit, { entries: [{ ...AUDIT_ENTRY, data: null }] }],
  ])('refuses an answer of the wrong shape', async (load, body) => {
    answer(200, body)
    await expect(load()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('refuses a body that is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>')),
    )
    await expect(loadProfile()).rejects.toMatchObject({ kind: 'contract' })
  })

  it('says when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('down'))),
    )
    await expect(loadProfile()).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('changing the bar', () => {
  it('sends only the changes with PATCH', async () => {
    const fetcher = answer(200, PROFILE)
    await saveProfile({ city: 'Vigo' }, 'proof')
    expect(fetcher.mock.calls.at(-1)).toMatchObject([
      '/api/v1/venue',
      {
        method: 'PATCH',
        body: '{"city":"Vigo"}',
        headers: { 'X-Pin-Confirmation': 'proof' },
      },
    ])
    answer(200, SETTINGS)
    await expect(saveSettings({ demo_mode: true }, 'proof')).resolves.toEqual(SETTINGS)
  })

  it('calls a refused change invalid', async () => {
    answer(422)
    await expect(saveProfile({ city: 'x' }, 'proof')).rejects.toMatchObject({ kind: 'invalid' })
  })
})

describe('confirming the PIN', () => {
  it('accepts a 204 and keeps its confirmation', async () => {
    const fetcher = answer(204, undefined, { 'X-Pin-Confirmation': 'proof' })
    await expect(confirmPin('4821')).resolves.toEqual({ ok: true, confirmation: 'proof' })
    expect(fetcher.mock.calls.at(-1)).toMatchObject([
      '/api/v1/staff/auth/confirm-pin',
      { method: 'POST', body: '{"pin":"4821"}' },
    ])
  })

  it.each([
    [401, { code: 'wrong_pin', attempts_left: 2 }, { kind: 'wrong', attemptsLeft: 2 }],
    [401, { code: 'wrong_pin' }, { kind: 'wrong', attemptsLeft: null }],
    [401, { code: 'unauthorized' }, { kind: 'session-ended' }],
    [403, { code: 'forbidden' }, { kind: 'forbidden' }],
    [
      423,
      { code: 'locked', locked_until: '2026-12-07T22:00:00.000Z' },
      { kind: 'locked', lockedUntil: new Date('2026-12-07T22:00:00.000Z') },
    ],
    [429, { code: 'rate_limited' }, { kind: 'rate-limited' }],
    [500, {}, { kind: 'failed' }],
  ])('reads a %i refusal', async (status, error, expected) => {
    answer(status, { error })
    await expect(confirmPin('4821')).resolves.toEqual({ ok: false, ...expected })
  })

  it('fails when a 204 brings no confirmation', async () => {
    answer(204)
    await expect(confirmPin('4821')).resolves.toEqual({ ok: false, kind: 'failed' })
  })

  it('fails without sending a PIN of the wrong shape, or without a server', async () => {
    const fetcher = answer(204)
    await expect(confirmPin('48')).resolves.toEqual({ ok: false, kind: 'failed' })
    expect(fetcher).not.toHaveBeenCalled()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('down'))),
    )
    await expect(confirmPin('4821')).resolves.toEqual({ ok: false, kind: 'failed' })
  })
})
