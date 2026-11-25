// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pinSignIn } from './device'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function secondsFor(retryAfter: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 429, headers: { 'Retry-After': retryAfter } })),
  )
  const outcome = await pinSignIn('1234')
  return outcome.ok === false && outcome.kind === 'rate-limited' ? outcome.retryAfterSeconds : null
}

describe('pinSignIn Retry-After', () => {
  it.each([
    ['0', 60],
    ['-5', 60],
    ['Infinity', 60],
    ['NaN', 60],
    ['90', 90],
    ['0.4', 1],
    ['999999', 3600],
  ])('reads %s as %i seconds', async (header, seconds) => {
    expect(await secondsFor(header)).toBe(seconds)
  })
})
