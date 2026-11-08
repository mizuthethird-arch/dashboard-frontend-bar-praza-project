// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { saveRememberDevice, savedRememberDevice } from './remember-device'

const KEY = 'praza-remember-device'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('savedRememberDevice', () => {
  it('reads a saved yes as ticked', () => {
    localStorage.setItem(KEY, 'yes')

    expect(savedRememberDevice()).toBe(true)
  })

  it('reads nothing saved, or any other value, as unticked', () => {
    expect(savedRememberDevice()).toBe(false)

    localStorage.setItem(KEY, 'maybe')
    expect(savedRememberDevice()).toBe(false)
  })

  it('reads as unticked when storage refuses to be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })

    expect(savedRememberDevice()).toBe(false)
  })
})

describe('saveRememberDevice', () => {
  it('writes yes or no under its one key', () => {
    saveRememberDevice(true)
    expect(localStorage.getItem(KEY)).toBe('yes')

    saveRememberDevice(false)
    expect(localStorage.getItem(KEY)).toBe('no')
  })

  it('does not throw when storage refuses the write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

    expect(() => saveRememberDevice(true)).not.toThrow()
  })
})
