import { describe, expect, it } from 'vitest'
import { ACEITE, ESTRELLA, PULPO } from '../../../test/stock-api'
import type { StockItem } from './stock-api'
import { levelOf } from './stock-level'

const item = (change: Partial<StockItem>): StockItem => ({ ...PULPO, ...change }) as StockItem

describe('levelOf', () => {
  it('marks an item under its minimum as low, with the fill against twice the minimum', () => {
    expect(levelOf(PULPO as StockItem)).toEqual({ state: 'Bajo mínimo', tone: 'low', percent: 20 })
  })

  it('marks an item up to one and a half times its minimum as justo', () => {
    expect(levelOf(ACEITE as StockItem)).toEqual({ state: 'Justo', tone: 'tight', percent: 70 })
    expect(levelOf(item({ on_hand_milli: 4_500_000, below_min: false })).state).toBe('Justo')
  })

  it('marks a well stocked item as OK and caps the fill at 100', () => {
    expect(levelOf(item({ on_hand_milli: 22_000_000, below_min: false }))).toEqual({
      state: 'OK',
      tone: 'ok',
      percent: 100,
    })
  })

  it('fills a full meter for an item without a minimum', () => {
    expect(levelOf(item({ min_level_milli: 0, on_hand_milli: 0, below_min: false }))).toEqual({
      state: 'OK',
      tone: 'ok',
      percent: 100,
    })
  })

  it('says archived first, then not tracked, with no meter', () => {
    expect(levelOf(ESTRELLA as StockItem)).toEqual({
      state: 'Archivado',
      tone: 'off',
      percent: null,
    })
    expect(levelOf(item({ tracking: false }))).toEqual({
      state: 'No se controla',
      tone: 'off',
      percent: null,
    })
  })
})
