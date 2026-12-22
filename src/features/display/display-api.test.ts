// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadDisplay, wakeDisplay } from './display-api'

type Call = { path: string; init: RequestInit }

// Answers every call with the response the test gives, and records the calls.
function stubApi(answer: () => Response) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      calls.push({ path, init })
      return answer()
    }),
  )
  return calls
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

const lostConnection = () => {
  throw new TypeError('Failed to fetch')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('wakeDisplay', () => {
  it('posts the heartbeat with the CSRF header and cookies', async () => {
    const calls = stubApi(() => json(200, { config: {}, commands: [] }))

    expect(await wakeDisplay()).toBe('ok')

    expect(calls).toHaveLength(1)
    expect(calls[0].path).toBe('/api/v1/devices/heartbeat')
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.credentials).toBe('include')
    expect(calls[0].init.headers).toHaveProperty('X-CSRF-Token')
  })

  it('says a 401 is a screen that is not paired', async () => {
    stubApi(() => json(401, { error: { code: 'device_revoked' } }))

    expect(await wakeDisplay()).toBe('unpaired')
  })

  it.each([403, 429, 500, 503])('says a %i is a failure', async (status) => {
    stubApi(() => json(status))

    expect(await wakeDisplay()).toBe('failed')
  })

  it('says a lost connection is a failure', async () => {
    stubApi(lostConnection)

    expect(await wakeDisplay()).toBe('failed')
  })
})

describe('loadDisplay', () => {
  it('reads the numbers without the cache', async () => {
    const calls = stubApi(() => json(200, { preparing: ['42'], ready: ['41'] }))

    expect(await loadDisplay()).toEqual({ preparing: ['42'], ready: ['41'] })

    expect(calls[0].path).toBe('/api/v1/display/ready')
    expect(calls[0].init.cache).toBe('no-store')
  })

  it('drops every extra field', async () => {
    stubApi(() => json(200, { preparing: [], ready: ['41'], customer_name: 'Pablo' }))

    expect(await loadDisplay()).toEqual({ preparing: [], ready: ['41'] })
  })

  it.each([
    ['null', null],
    ['a list', []],
    ['a text', 'nope'],
    ['no preparing', { ready: [] }],
    ['no ready', { preparing: [] }],
    ['a list that is not one', { preparing: '42', ready: [] }],
    ['a number that is not a text', { preparing: [], ready: [41] }],
    ['a whole order', { preparing: [{ number: '42', customer_name: 'Pablo' }], ready: [] }],
  ])('gives nothing for a body with %s', async (_case, body) => {
    stubApi(() => json(200, body))

    expect(await loadDisplay()).toBeUndefined()
  })

  it('gives nothing for a body that is not JSON', async () => {
    stubApi(() => new Response('<html>', { status: 200 }))

    expect(await loadDisplay()).toBeUndefined()
  })

  it.each([401, 403, 500])('gives nothing for a %i', async (status) => {
    stubApi(() => json(status, { preparing: ['42'], ready: [] }))

    expect(await loadDisplay()).toBeUndefined()
  })

  it('gives nothing when the connection is lost', async () => {
    stubApi(lostConnection)

    expect(await loadDisplay()).toBeUndefined()
  })
})
