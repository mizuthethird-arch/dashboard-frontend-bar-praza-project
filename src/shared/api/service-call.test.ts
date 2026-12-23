// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { json } from '../../test/bar-api'
import { ApiError } from './errors'
import { callService, createRequestKeys } from './service-call'

afterEach(() => vi.unstubAllGlobals())

const answer = (reply: () => Response) => {
  const fetcher = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => reply())
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

const failure = (code: string, status: number) => json({ error: { code, message: 'x' } }, status)

describe('callService', () => {
  it('sends the body and the idempotency key, and answers the JSON', async () => {
    const fetcher = answer(json({ ok: 1 }))
    expect(
      await callService('/things', { method: 'POST', body: { a: 1 }, idempotencyKey: 'key-1' }),
    ).toEqual({ ok: 1 })
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('/api/v1/things')
    expect(init?.body).toBe('{"a":1}')
    expect(init?.headers).toMatchObject({
      'Content-Type': 'application/json',
      'Idempotency-Key': 'key-1',
    })
  })

  it('sends no body headers on a read', async () => {
    const fetcher = answer(json({}))
    await callService('/things')
    expect(fetcher.mock.calls[0][1]?.headers).not.toHaveProperty('Content-Type')
    expect(fetcher.mock.calls[0][1]?.headers).not.toHaveProperty('Idempotency-Key')
  })

  it('says a known refusal in words', async () => {
    answer(failure('ai_daily_limit', 429))
    await expect(callService('/x')).rejects.toThrow('Se llegó al límite de textos de hoy.')
  })

  it.each([
    [422, 'strange', 'invalid'],
    [400, 'toString', 'invalid'],
    [403, 'forbidden', 'forbidden'],
  ])('answers the kind of a %s with the code %s', async (status, code, kind) => {
    answer(failure(code, status))
    await expect(callService('/x')).rejects.toMatchObject({ kind })
  })

  it('fails on an answer without JSON and when the network is down', async () => {
    answer(() => new Response('oops', { status: 500 }))
    await expect(callService('/x')).rejects.toBeInstanceOf(ApiError)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')))
    await expect(callService('/x')).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('createRequestKeys', () => {
  it('keeps the key for the same request and changes it for another or after it is done', () => {
    const keys = createRequestKeys()
    const first = keys.keyFor({ a: 1 })
    expect(keys.keyFor({ a: 1 })).toBe(first)
    const second = keys.keyFor({ a: 2 })
    expect(second).not.toBe(first)
    keys.done()
    expect(keys.keyFor({ a: 2 })).not.toBe(second)
  })
})
