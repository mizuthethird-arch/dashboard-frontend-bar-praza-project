import { describe, expect, it } from 'vitest'
import { quantityText, toMilli, toAmount, UNIT_LABELS } from './quantity'

describe('quantities in thousandths', () => {
  it('shows grams as kg, millilitres as l and pieces as ud, with a decimal comma', () => {
    expect(quantityText(1_200_000, 'g')).toBe('1,2 kg')
    expect(quantityText(7_000_000, 'ml')).toBe('7 l')
    expect(quantityText(18_000, 'unit')).toBe('18 ud')
    expect(quantityText(250_000, 'g')).toBe('0,25 kg')
    expect(quantityText(-500_000, 'g')).toBe('-0,5 kg')
  })

  it('turns what the person typed in kg, l or ud into thousandths of the unit', () => {
    expect(toMilli('1,2', 'g')).toBe(1_200_000)
    expect(toMilli('0.25', 'ml')).toBe(250_000)
    expect(toMilli('48', 'unit')).toBe(48_000)
    expect(toMilli(' 3 ', 'g')).toBe(3_000_000)
  })

  it('refuses what is not a number from 0 up', () => {
    for (const text of ['', 'abc', '-1', '1,2,3', '1e3']) expect(toMilli(text, 'g')).toBeNull()
  })

  it('turns thousandths back into the typed amount', () => {
    expect(toAmount(1_200_000, 'g')).toBe('1,2')
    expect(toAmount(48_000, 'unit')).toBe('48')
  })

  it('names the units as the bar says them', () => {
    expect(UNIT_LABELS).toEqual({ g: 'kg', ml: 'l', unit: 'ud' })
  })
})
