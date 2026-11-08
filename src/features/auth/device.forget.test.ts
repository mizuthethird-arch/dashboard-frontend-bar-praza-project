// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetDevice } from './device'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('forgetDevice', () => {
  it.each([204, 401, 404])('counts a %i answer as a device that is gone', async (status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status })),
    )

    expect(await forgetDevice()).toBe(true)
  })

  it.each([400, 403, 500, 503])('does not count a %i answer as forgotten', async (status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status })),
    )

    expect(await forgetDevice()).toBe(false)
  })

  it('does not count an unreachable API as forgotten', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )

    expect(await forgetDevice()).toBe(false)
  })
})
