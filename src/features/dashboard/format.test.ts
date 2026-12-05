import { describe, expect, it } from 'vitest'
import { allergenText, businessDateLabel, euro, hourMinute, priceText, untilLabel } from './format'

describe('the dashboard formats', () => {
  it('formats cents as es-ES euros, the way the design writes them', () => {
    expect(euro(7150)).toBe('71,50 €')
    expect(euro(1430)).toBe('14,30 €')
    expect(euro(0)).toBe('0,00 €')
    expect(euro(123456)).toBe('1234,56 €')
  })

  it('shows the pickup time as the venue clock, whatever the reader’s zone', () => {
    expect(hourMinute('2026-10-19T21:10:00+02:00')).toBe('21:10')
    expect(hourMinute('2026-10-19T19:10:00Z')).toBe('21:10')
  })

  it('writes the business date in capitals, in Spanish, with no full stop', () => {
    expect(businessDateLabel('2026-10-19')).toBe('LUNES 19 OCT')
  })

  it('refuses a date that is not a date', () => {
    expect(() => businessDateLabel('19/10/2026')).toThrow()
    expect(() => businessDateLabel('2026-13-40')).toThrow()
  })

  it('names the end of a pause by its time, or as the rest of the day', () => {
    expect(untilLabel('2026-10-19T21:50:00+02:00')).toBe('hasta 21:50')
    expect(untilLabel(null)).toBe('resto del día')
  })
})

describe('the carta formats', () => {
  it('names the allergens in Spanish and shows a dish with none as a dash', () => {
    expect(allergenText(['gluten', 'pescado'])).toBe('Gluten, Pescado')
    expect(allergenText([])).toBe('—')
  })

  it('shows an allergen the page has no name for as the code the API sent', () => {
    expect(allergenText(['sésamo'])).toBe('sésamo')
  })

  it('writes each price of a dish, separated by a slash, then the euro sign', () => {
    expect(priceText([1100, 1900])).toBe('11,00 / 19,00 €')
    expect(priceText([450])).toBe('4,50 €')
  })
})

describe('the 14 EU allergens', () => {
  it('has a Spanish name for each code the catalog sends', () => {
    const codes = [
      'gluten',
      'crustaceos',
      'huevo',
      'pescado',
      'cacahuetes',
      'soja',
      'leche',
      'frutos_secos',
      'apio',
      'mostaza',
      'sesamo',
      'sulfitos',
      'altramuces',
      'moluscos',
    ]
    for (const code of codes) expect(allergenText([code])).toMatch(/^[A-ZÁÉÍÓÚ]/)
    expect(allergenText(['frutos_secos', 'sesamo'])).toBe('Frutos de cáscara, Sésamo')
  })
})
