// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setPin } from './pin-set'

// The PUT is the only call that answers 422; the CSRF cookie is already there, so no other call is made.
const refuse = (body: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status: 422 })),
  )

beforeEach(() => {
  document.cookie = 'bp_csrf=tok; path=/'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the reasons of a weak PIN', () => {
  it('a body that is not JSON gives no reasons', async () => {
    refuse('not json')

    expect(await setPin('1234')).toEqual({ ok: false, kind: 'weak', reasons: [] })
  })

  it('a body without a list of reasons gives no reasons', async () => {
    refuse(JSON.stringify({ error: { reasons: 'sequential' } }))

    expect(await setPin('1234')).toEqual({ ok: false, kind: 'weak', reasons: [] })
  })

  it('reasons that are not text codes are dropped, the text ones are kept', async () => {
    refuse(JSON.stringify({ error: { reasons: ['repeated', 7, null] } }))

    expect(await setPin('1111')).toEqual({ ok: false, kind: 'weak', reasons: ['repeated'] })
  })
})
