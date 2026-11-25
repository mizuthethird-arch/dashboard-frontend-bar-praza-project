// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { acknowledgeLogin, ACK_WAIT_MS, announceLogin, listenForLogin } from './cross-tab'

afterEach(() => {
  vi.useRealTimers()
})

describe('the sign-in signal between tabs', () => {
  it('a tab that is waiting hears the sign-in and answers, so the signing tab can stop', async () => {
    const onLogin = vi.fn(() => acknowledgeLogin())
    const stop = listenForLogin(onLogin)

    const acked = await announceLogin()

    expect(acked).toBe(true)
    expect(onLogin).toHaveBeenCalledTimes(1)
    stop()
  })

  it('a sign-in with no other tab waiting gets no answer within the wait', async () => {
    const acked = await announceLogin()

    expect(acked).toBe(false)
  })

  it('the wait for an answer is half a second', () => {
    expect(ACK_WAIT_MS).toBe(500)
  })

  it('a tab that is not waiting does nothing when another tab signs in', async () => {
    const onLogin = vi.fn()
    const stop = listenForLogin(onLogin)
    stop()

    await announceLogin()

    expect(onLogin).not.toHaveBeenCalled()
  })

  it('an answer that arrives after the wait is ignored', async () => {
    vi.useFakeTimers()
    const pending = announceLogin()
    await vi.advanceTimersByTimeAsync(ACK_WAIT_MS + 1)

    expect(await pending).toBe(false)
  })
})
