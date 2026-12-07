// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import {
  photoProblem,
  UNCONFIRMED_ALLERGENS_MESSAGE,
  emptyDish,
  parseEuros,
  hasTexts,
  translationFields,
  validateDish,
  type DishForm,
} from './dish-form'

const filled = (overrides: Partial<DishForm> = {}): DishForm => ({
  ...emptyDish('raciones'),
  name: 'Pulpo á feira',
  variants: [{ name: 'Única', price: '12,50' }],
  allergens: [],
  channel: 'all',
  ...overrides,
})

describe('parseEuros', () => {
  it.each([
    ['12,50', 1250],
    ['12.5', 1250],
    ['0,05', 5],
    ['7', 700],
    [' 3,10 ', 310],
  ])('reads %j as %i cents', (text, cents) => {
    expect(parseEuros(text)).toBe(cents)
  })

  it.each(['', '-1', '1,234', 'doce', '1.2.3', '1000000'])('refuses %j as a price', (text) => {
    expect(parseEuros(text)).toBeNull()
  })
})

describe('validateDish', () => {
  it('accepts a complete dish', () => {
    expect(validateDish(filled())).toEqual({})
  })

  it('requires the Spanish name', () => {
    expect(validateDish(filled({ name: '   ' })).name).toBe('Escribe el nombre en español.')
  })

  it('requires a category', () => {
    expect(validateDish(filled({ category: '' })).category).toBe('Elige una categoría.')
  })

  it('requires at least one price in euros with a name', () => {
    expect(validateDish(filled({ variants: [] })).variants).toBe('Añade al menos un precio.')
    expect(validateDish(filled({ variants: [{ name: 'Única', price: 'doce' }] })).variants).toMatch(
      /12,50/,
    )
    expect(validateDish(filled({ variants: [{ name: '', price: '12' }] })).variants).toMatch(
      /12,50/,
    )
  })

  it('blocks publishing while the allergens are unknown, and says why', () => {
    const errors = validateDish(filled({ allergens: null, channel: 'all' }))
    expect(errors.publish).toBe(UNCONFIRMED_ALLERGENS_MESSAGE)
  })

  it('still saves a hidden dish while its allergens are unknown', () => {
    expect(validateDish(filled({ allergens: null, channel: 'hidden' }))).toEqual({})
  })

  it('publishes once the allergens are saved, even when there are none', () => {
    expect(validateDish(filled({ allergens: [], channel: 'app' }))).toEqual({})
  })
})

describe('translation texts', () => {
  it('trims the texts that are sent', () => {
    expect(translationFields({ name: ' Polbo ', description: '  ' })).toEqual({
      name: 'Polbo',
      description: '',
    })
  })

  it('counts a language only when something was typed', () => {
    expect(hasTexts({ name: '  ', description: '' })).toBe(false)
    expect(hasTexts({ name: '', description: 'Con aceite' })).toBe(true)
  })
})

describe('photoProblem', () => {
  it.each([
    ['image/jpeg', 1000],
    ['image/png', 1000],
    ['image/webp', 8 * 1024 * 1024],
  ])('accepts a %s of %i bytes', (type, size) => {
    expect(photoProblem(new File([new Uint8Array(size)], 'plato', { type }))).toBeNull()
  })

  it('refuses another type, and a file over 8 MB', () => {
    expect(photoProblem(new File(['x'], 'plato.gif', { type: 'image/gif' }))).not.toBeNull()
    expect(
      photoProblem(
        new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'plato.jpg', { type: 'image/jpeg' }),
      ),
    ).not.toBeNull()
  })
})
