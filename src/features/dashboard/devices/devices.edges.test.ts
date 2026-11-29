// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPairingCode, loadDevices } from './devices'

// Answers the next call with the body and status the test gives.
function stubFetch(body: string, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  )
}

const ROW = {
  id: '6f1c2b1e-8d4a-4c3b-9e2f-1a2b3c4d5e6f',
  name: 'Tablet barra',
  kind: 'console_tablet',
  online: true,
  last_seen_at: null,
  revoked: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a row of the list that is malformed', () => {
  it.each([
    ['not an object', 5],
    ['an id that is not text', { ...ROW, id: 7 }],
    ['a name that is not text', { ...ROW, name: 5 }],
    ['a kind that is not text', { ...ROW, kind: 5 }],
    ['a revoked flag that is not a boolean', { ...ROW, revoked: 'no' }],
  ])('refuses the whole list when a row is %s', async (_label, row) => {
    stubFetch(JSON.stringify({ devices: [row] }))

    expect(await loadDevices()).toMatchObject({ ok: false, error: { kind: 'contract' } })
  })
})

describe('a pairing answer that is not an object', () => {
  it('refuses a created code whose body is not JSON', async () => {
    stubFetch('482917', 201)

    expect(await createPairingCode('console_tablet', 'Barra')).toMatchObject({
      ok: false,
      error: { kind: 'contract' },
    })
  })
})
