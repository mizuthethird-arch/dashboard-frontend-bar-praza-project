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

  it('sends DELETE to the device path with the cookies, so the API revokes the device', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    await forgetDevice()

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/staff/auth/device')
    expect(init.method).toBe('DELETE')
    expect(init.credentials).toBe('include')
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
