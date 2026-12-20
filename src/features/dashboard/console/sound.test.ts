import { afterEach, describe, expect, it, vi } from 'vitest'
import { createChime } from './sound'

class FakeContext {
  static made = 0
  state = 'suspended'
  currentTime = 0
  destination = {}
  oscillators: { started: boolean; stopped: boolean }[] = []
  constructor() {
    FakeContext.made += 1
  }
  resume() {
    this.state = 'running'
    return Promise.resolve()
  }
  createOscillator() {
    const oscillator = {
      started: false,
      stopped: false,
      frequency: { value: 0 },
      connect: (next: unknown) => next,
      start() {
        oscillator.started = true
      },
      stop() {
        oscillator.stopped = true
      },
    }
    this.oscillators.push(oscillator)
    return oscillator
  }
  createGain() {
    return {
      gain: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      connect: (next: unknown) => next,
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeContext.made = 0
})

describe('createChime', () => {
  it('stays silent until it is unlocked with a tap', async () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const chime = createChime()

    expect(chime.play()).toBe(false)
    expect(FakeContext.made).toBe(0)

    await chime.unlock()

    expect(chime.play()).toBe(true)
    expect(FakeContext.made).toBe(1)
  })

  it('plays a short two-note sound once unlocked', async () => {
    let context: FakeContext | undefined
    vi.stubGlobal(
      'AudioContext',
      class extends FakeContext {
        constructor() {
          super()
          context = this as FakeContext
        }
      },
    )
    const chime = createChime()
    await chime.unlock()

    chime.play()

    expect(context?.oscillators).toHaveLength(2)
    expect(context?.oscillators.every((o) => o.started && o.stopped)).toBe(true)
  })

  it('plays three notes for a late order', async () => {
    let context: FakeContext | undefined
    vi.stubGlobal(
      'AudioContext',
      class extends FakeContext {
        constructor() {
          super()
          context = this as FakeContext
        }
      },
    )
    const chime = createChime()
    await chime.unlock()

    expect(chime.play('late')).toBe(true)

    expect(context?.oscillators).toHaveLength(3)
  })

  it('reports no sound on a browser without audio', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const chime = createChime()

    expect(await chime.unlock()).toBe(false)
    expect(chime.play()).toBe(false)
  })

  it('reuses one audio context for every unlock', async () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const chime = createChime()

    expect(await chime.unlock()).toBe(true)
    expect(await chime.unlock()).toBe(true)

    expect(FakeContext.made).toBe(1)
  })
})
