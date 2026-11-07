// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  appliedTheme,
  currentTheme,
  followSystemTheme,
  saveTheme,
  savedTheme,
  subscribeTheme,
  systemTheme,
  THEME_STORAGE_KEY,
} from './theme-preference'

type ChangeListener = (event: { matches: boolean }) => void

/**
 * Stubs the dark color-scheme query. It keeps the change listeners it is given, so a test
 * can play the operating system switching theme with `changeTo`.
 */
function stubSystemScheme(dark: boolean) {
  const listeners = new Set<ChangeListener>()
  const query = {
    matches: dark,
    addEventListener: vi.fn((_type: string, listener: ChangeListener) => {
      listeners.add(listener)
    }),
    removeEventListener: vi.fn((_type: string, listener: ChangeListener) => {
      listeners.delete(listener)
    }),
  }
  const matchMedia = vi.fn(() => query)
  vi.stubGlobal('matchMedia', matchMedia)

  return {
    query,
    matchMedia,
    changeTo(matches: boolean) {
      for (const listener of listeners) listener({ matches })
    },
  }
}

/**
 * Stubs the dark color-scheme query the way browsers before Safari 14 offer it: only the
 * legacy addListener and removeListener, with no addEventListener.
 */
function stubLegacySystemScheme(dark: boolean) {
  const listeners = new Set<ChangeListener>()
  const query = {
    matches: dark,
    addListener: vi.fn((listener: ChangeListener) => {
      listeners.add(listener)
    }),
    removeListener: vi.fn((listener: ChangeListener) => {
      listeners.delete(listener)
    }),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  )

  return {
    query,
    changeTo(matches: boolean) {
      for (const listener of listeners) listener({ matches })
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
})

describe('systemTheme', () => {
  it('reads a light system as day', () => {
    stubSystemScheme(false)

    expect(systemTheme()).toBe('day')
  })

  it('reads a dark system as night', () => {
    stubSystemScheme(true)

    expect(systemTheme()).toBe('night')
  })

  it('asks the browser for the dark color scheme query', () => {
    const { matchMedia } = stubSystemScheme(true)

    systemTheme()

    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
  })

  it('falls back to day when the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)

    expect(systemTheme()).toBe('day')
  })
})

describe('savedTheme', () => {
  it('returns null when nothing is stored', () => {
    expect(savedTheme()).toBeNull()
  })

  it('returns a stored night choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'night')

    expect(savedTheme()).toBe('night')
  })

  it('returns a stored day choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'day')

    expect(savedTheme()).toBe('day')
  })

  it('returns null for an unknown stored value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'blue')

    expect(savedTheme()).toBeNull()
  })

  it('returns null for an empty stored value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, '')

    expect(savedTheme()).toBeNull()
  })

  it('returns null when storage cannot be read', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'night')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(savedTheme()).toBeNull()
  })
})

describe('saveTheme', () => {
  it('stores the choice under the praza-theme key', () => {
    saveTheme('night')

    expect(THEME_STORAGE_KEY).toBe('praza-theme')
    expect(localStorage.getItem('praza-theme')).toBe('night')
  })

  it('reads back the most recent choice', () => {
    saveTheme('day')
    expect(savedTheme()).toBe('day')

    saveTheme('night')
    expect(savedTheme()).toBe('night')
  })

  it('does not throw when storage refuses the write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(() => saveTheme('night')).not.toThrow()
  })
})

describe('currentTheme', () => {
  it('follows a light system when nothing is saved', () => {
    stubSystemScheme(false)

    expect(currentTheme()).toBe('day')
  })

  it('follows a dark system when nothing is saved', () => {
    stubSystemScheme(true)

    expect(currentTheme()).toBe('night')
  })

  it('uses a saved night choice over a light system', () => {
    stubSystemScheme(false)
    saveTheme('night')

    expect(currentTheme()).toBe('night')
  })

  it('uses a saved day choice over a dark system', () => {
    stubSystemScheme(true)
    saveTheme('day')

    expect(currentTheme()).toBe('day')
  })

  it('falls back to the system when the stored value is invalid', () => {
    stubSystemScheme(true)
    localStorage.setItem(THEME_STORAGE_KEY, 'blue')

    expect(currentTheme()).toBe('night')
  })

  it('falls back to the system when storage cannot be read', () => {
    stubSystemScheme(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(currentTheme()).toBe('night')
  })

  it('falls back to day when nothing is saved and the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)

    expect(currentTheme()).toBe('day')
  })
})

describe('applyTheme', () => {
  it('marks the night theme on the root element', () => {
    applyTheme('night')

    expect(document.documentElement.dataset.theme).toBe('night')
  })

  it('removes the theme attribute for day', () => {
    applyTheme('night')

    applyTheme('day')

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('handles a repeated apply of the same theme', () => {
    applyTheme('night')
    applyTheme('night')
    expect(document.documentElement.dataset.theme).toBe('night')

    applyTheme('day')
    applyTheme('day')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })
})

describe('appliedTheme', () => {
  it('reads night while the root element is marked night', () => {
    document.documentElement.dataset.theme = 'night'

    expect(appliedTheme()).toBe('night')
  })

  it('reads day when the root element carries no mark', () => {
    expect(appliedTheme()).toBe('day')
  })

  it('reads the theme that applyTheme last set, whatever storage holds', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'night')
    applyTheme('day')

    expect(appliedTheme()).toBe('day')
  })
})

describe('subscribeTheme', () => {
  it('runs every subscribed listener when a theme is applied', () => {
    const first = vi.fn()
    const second = vi.fn()
    const stopFirst = subscribeTheme(first)
    const stopSecond = subscribeTheme(second)

    applyTheme('night')

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
    stopFirst()
    stopSecond()
  })

  it('runs the listeners after the attribute is set or removed', () => {
    const seen: (string | undefined)[] = []
    const stop = subscribeTheme(() => seen.push(document.documentElement.dataset.theme))

    applyTheme('night')
    applyTheme('day')

    expect(seen).toEqual(['night', undefined])
    stop()
  })

  it('stops running a listener after its unsubscribe', () => {
    const listener = vi.fn()
    const stop = subscribeTheme(listener)

    stop()
    applyTheme('night')

    expect(listener).not.toHaveBeenCalled()
  })

  it('reaches subscribers when the system changes and followSystemTheme applies it', () => {
    const system = stubSystemScheme(false)
    const listener = vi.fn()
    const stopListener = subscribeTheme(listener)
    const stopFollowing = followSystemTheme(applyTheme)

    system.changeTo(true)

    expect(listener).toHaveBeenCalledTimes(1)
    stopFollowing()
    stopListener()
  })
})

describe('followSystemTheme', () => {
  it('reports a switch to a dark system as night', () => {
    const system = stubSystemScheme(false)
    const onChange = vi.fn()
    followSystemTheme(onChange)

    system.changeTo(true)

    expect(onChange).toHaveBeenCalledWith('night')
  })

  it('reports a switch to a light system as day', () => {
    const system = stubSystemScheme(true)
    const onChange = vi.fn()
    followSystemTheme(onChange)

    system.changeTo(false)

    expect(onChange).toHaveBeenCalledWith('day')
  })

  it('listens for changes on the dark color-scheme query', () => {
    const system = stubSystemScheme(false)

    followSystemTheme(vi.fn())

    expect(system.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
    expect(system.query.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })

  it('does not call onChange when a choice is saved', () => {
    const system = stubSystemScheme(false)
    const onChange = vi.fn()
    followSystemTheme(onChange)

    saveTheme('night')
    system.changeTo(true)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('ignores system changes once a choice is saved', () => {
    const system = stubSystemScheme(false)
    const onChange = vi.fn()
    followSystemTheme(onChange)
    saveTheme('day')

    system.changeTo(true)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops reporting system changes after it is unsubscribed', () => {
    const system = stubSystemScheme(false)
    const onChange = vi.fn()
    const stop = followSystemTheme(onChange)

    stop()
    system.changeTo(true)

    expect(onChange).not.toHaveBeenCalled()
  })

  it('reports system changes through addListener when addEventListener is missing', () => {
    const system = stubLegacySystemScheme(false)
    const onChange = vi.fn()

    followSystemTheme(onChange)
    system.changeTo(true)

    expect(system.query.addListener).toHaveBeenCalledWith(expect.any(Function))
    expect(onChange).toHaveBeenCalledWith('night')
  })

  it('stops reporting through removeListener after it is unsubscribed', () => {
    const system = stubLegacySystemScheme(false)
    const onChange = vi.fn()

    const stop = followSystemTheme(onChange)
    stop()
    system.changeTo(true)

    expect(system.query.removeListener).toHaveBeenCalledWith(
      system.query.addListener.mock.calls[0][0],
    )
    expect(onChange).not.toHaveBeenCalled()
  })

  it('returns a no-op when the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    const onChange = vi.fn()

    const stop = followSystemTheme(onChange)

    expect(typeof stop).toBe('function')
    expect(() => stop()).not.toThrow()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('returns a no-op when the query has no addEventListener', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    )
    const onChange = vi.fn()

    const stop = followSystemTheme(onChange)

    expect(typeof stop).toBe('function')
    expect(() => stop()).not.toThrow()
    expect(onChange).not.toHaveBeenCalled()
  })
})
