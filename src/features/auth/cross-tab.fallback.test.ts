// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acknowledgeLogin, announceLogin, listenForLogin } from './cross-tab'

afterEach(() => {
  vi.unstubAllGlobals()
})

// A browser with no BroadcastChannel: the tab signs in and goes on alone.
describe('without BroadcastChannel', () => {
  it('no answer is expected, so the signing tab goes on alone', async () => {
    vi.stubGlobal('BroadcastChannel', undefined)

    expect(await announceLogin()).toBe(false)
  })

  it('listening does nothing and can be stopped', () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    const onLogin = vi.fn()

    const stop = listenForLogin(onLogin)

    expect(() => stop()).not.toThrow()
    expect(onLogin).not.toHaveBeenCalled()
  })

  it('acknowledging does nothing', () => {
    vi.stubGlobal('BroadcastChannel', undefined)

    expect(() => acknowledgeLogin()).not.toThrow()
  })
})
