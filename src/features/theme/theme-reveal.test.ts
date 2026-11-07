// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  revealOriginFrom,
  startThemeReveal,
  themeRevealKeyframes,
  themeRevealRadius,
} from './theme-reveal'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'startViewTransition')
})

describe('themeRevealRadius', () => {
  it('reaches the farthest viewport corner from the origin', () => {
    expect(themeRevealRadius({ x: 0, y: 0 }, 100, 100)).toBe(Math.ceil(Math.hypot(100, 100)))
    expect(themeRevealRadius({ x: 30, y: 40 }, 100, 100)).toBe(Math.ceil(Math.hypot(70, 60)))
  })
})

describe('themeRevealKeyframes', () => {
  it('grows the circle from the origin to the radius', () => {
    expect(themeRevealKeyframes({ x: 30, y: 40 }, 120)).toEqual([
      'circle(0px at 30px 40px)',
      'circle(120px at 30px 40px)',
    ])
  })
})

describe('revealOriginFrom', () => {
  it('returns the centre of the control', () => {
    const element = document.createElement('button')
    element.getBoundingClientRect = () => ({ left: 100, top: 50, width: 40, height: 20 }) as DOMRect

    expect(revealOriginFrom(element)).toEqual({ x: 120, y: 60 })
  })
})

describe('startThemeReveal', () => {
  it('switches instantly when reduced motion is requested', () => {
    const update = vi.fn()
    const start = vi.fn()
    Reflect.set(document, 'startViewTransition', start)

    expect(startThemeReveal(update, { x: 10, y: 10 }, true)).toBe(false)
    expect(update).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()
  })

  it('switches instantly when the browser has no view transitions', () => {
    const update = vi.fn()

    expect(startThemeReveal(update, { x: 10, y: 10 }, false)).toBe(false)
    expect(update).toHaveBeenCalledTimes(1)
  })

  it('runs the update inside a view transition and animates the new snapshot', async () => {
    const update = vi.fn()
    const animate = vi.fn()
    const ready = Promise.resolve()
    const start = vi.fn((run: () => void) => {
      run()
      return { ready }
    })
    Reflect.set(document, 'startViewTransition', start)
    Reflect.set(document.documentElement, 'animate', animate)
    Object.defineProperty(window, 'innerWidth', { value: 800, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true })

    expect(startThemeReveal(update, { x: 100, y: 50 }, false)).toBe(true)
    expect(update).toHaveBeenCalledTimes(1)
    expect(start).toHaveBeenCalledTimes(1)

    await ready
    await Promise.resolve()
    expect(animate).toHaveBeenCalledTimes(1)
    const [keyframes, options] = animate.mock.calls[0]
    expect(keyframes).toEqual([
      { clipPath: 'circle(0px at 100px 50px)' },
      { clipPath: `circle(${Math.ceil(Math.hypot(700, 550))}px at 100px 50px)` },
    ])
    expect(options.pseudoElement).toBe('::view-transition-new(root)')
    expect(options.duration).toBeGreaterThan(0)
  })

  it('still switches when the element cannot animate', async () => {
    const update = vi.fn()
    const ready = Promise.resolve()
    Reflect.set(document, 'startViewTransition', (run: () => void) => {
      run()
      return { ready }
    })
    const animate = document.documentElement.animate
    Reflect.set(document.documentElement, 'animate', undefined)

    expect(startThemeReveal(update, { x: 1, y: 1 }, false)).toBe(true)
    await ready
    await Promise.resolve()

    expect(update).toHaveBeenCalledTimes(1)
    Reflect.set(document.documentElement, 'animate', animate)
  })

  it('swallows a skipped transition: the theme change already happened', async () => {
    const update = vi.fn()
    const ready = Promise.reject(new Error('skipped'))
    Reflect.set(document, 'startViewTransition', (run: () => void) => {
      run()
      return { ready }
    })

    expect(startThemeReveal(update, { x: 1, y: 1 }, false)).toBe(true)
    await expect(ready).rejects.toThrow('skipped')
    await Promise.resolve()

    expect(update).toHaveBeenCalledTimes(1)
  })
})
