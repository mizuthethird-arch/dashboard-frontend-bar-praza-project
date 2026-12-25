import { describe, expect, it } from 'vitest'
import type { Bundle } from './bundles-api'
import {
  bundleFormOf,
  bundleProblem,
  dayChoicesFor,
  daysText,
  emptyBundle,
  emptyCourse,
  toBundleInput,
  type BundleForm,
} from './bundle-form'

const course = (name: string, ...options: { variantId: string; price: string }[]) => ({
  ...emptyCourse(),
  name,
  options,
})

const form = (extra: Partial<BundleForm> = {}): BundleForm => ({
  ...emptyBundle(),
  name: 'Menú del día',
  price: '13,50',
  days: [1, 2, 3, 4, 5],
  startsAt: '13:00',
  endsAt: '16:00',
  isActive: true,
  description: '',
  courses: [
    course('Primero', { variantId: 'v1', price: '' }, { variantId: 'v2', price: '1,50' }),
    course('Segundo', { variantId: 'v1', price: '0' }),
  ],
  ...extra,
})

const CALDO = { variantId: 'v1', price: '' }

const NO_TEXTS = { name: null, description: null, courses: [null, null] }

const PRICE = 'El precio es un importe en euros mayor que 0, como 13,50.'
const HOURS = 'La hora de fin tiene que ser posterior a la de inicio.'
const COURSE = 'Cada plato del menú necesita un nombre y al menos una opción.'
const OPTION = 'Cada opción necesita un plato de la carta y un suplemento en euros, como 1,50.'

describe('bundleProblem', () => {
  it('accepts a complete menu, also with the same dish in two courses', () => {
    expect(bundleProblem(form())).toBeNull()
  })

  it.each<[string, Partial<BundleForm>, string]>([
    ['a blank name', { name: ' ' }, 'Escribe el nombre del menú.'],
    ['no price', { price: '' }, PRICE],
    ['a price of 0', { price: '0' }, PRICE],
    ['a price in letters', { price: 'trece' }, PRICE],
    ['a negative price', { price: '-3' }, PRICE],
    ['an end before the start', { startsAt: '16:00', endsAt: '13:00' }, HOURS],
    ['an end equal to the start', { startsAt: '13:00', endsAt: '13:00' }, HOURS],
    ['no end', { endsAt: '' }, HOURS],
    ['no start', { startsAt: '' }, HOURS],
    ['no courses', { courses: [] }, 'Añade al menos un plato al menú.'],
    ['a course without a name', { courses: [course(' ', CALDO)] }, COURSE],
    ['a course without options', { courses: [course('Primero')] }, COURSE],
    [
      'an option without a dish',
      { courses: [course('Primero', { variantId: '', price: '' })] },
      OPTION,
    ],
    [
      'an option with a bad price',
      { courses: [course('Primero', { variantId: 'v1', price: '-1' })] },
      OPTION,
    ],
    [
      'the same dish twice in a course',
      { courses: [course('Primero', CALDO, { ...CALDO, price: '1' })] },
      'Una opción está repetida en el mismo plato.',
    ],
    [
      'two courses with one name',
      { courses: [course('Primero', CALDO), course(' Primero ', CALDO)] },
      'Dos platos del menú tienen el mismo nombre.',
    ],
  ])('refuses %s', (_name, extra, message) => {
    expect(bundleProblem(form(extra))).toBe(message)
  })
})

describe('the dates of the form', () => {
  it.each([
    ['none', '', ''],
    ['only the first', '2026-12-24', ''],
    ['only the last', '', '2026-12-31'],
    ['the same day', '2026-12-24', '2026-12-24'],
    ['one day after another', '2026-12-31', '2027-01-01'],
  ])('accepts %s', (_name, startsOn, endsOn) => {
    expect(bundleProblem(form({ startsOn, endsOn }))).toBeNull()
  })

  it('refuses a last day before the first', () => {
    expect(bundleProblem(form({ startsOn: '2026-12-24', endsOn: '2026-12-23' }))).toBe(
      'El último día no puede ser anterior al primero.',
    )
  })

  it('sends an empty date as null', () => {
    expect(toBundleInput(form({ startsOn: '2026-12-24', endsOn: '' }))).toMatchObject({
      starts_on: '2026-12-24',
      ends_on: null,
    })
  })
})

describe('a saved menu in the form', () => {
  const saved: Bundle = {
    id: 'b1',
    name: 'Menú del día',
    description: null,
    price_cents: 1350,
    is_active: true,
    days: [1],
    starts_at: '13:00',
    ends_at: '16:00',
    starts_on: '2026-12-24',
    ends_on: '2026-12-31',
    translations: {
      gl: { name: 'Menú do día', description: 'Con pan', courses: ['Primeiro', null] },
      en: { name: null, description: null, courses: [null, 'Main'] },
      pt: { name: null, description: null, courses: [null, null] },
    },
    courses: ['Primero', 'Segundo'].map((name) => ({
      name,
      options: [{ id: `o-${name}`, variant_id: 'v1', name: 'Caldo', price_delta_cents: 0 }],
    })),
  }

  it('is sent back with the same dates and translations', () => {
    const { starts_on, ends_on, translations } = saved
    expect(toBundleInput(bundleFormOf(saved))).toMatchObject({ starts_on, ends_on, translations })
  })
})

describe('toBundleInput', () => {
  it('sends trimmed texts, whole cents and null for no description', () => {
    expect(toBundleInput(form({ id: 'b1', name: ' Menú del día ' }))).toEqual({
      name: 'Menú del día',
      description: null,
      price_cents: 1350,
      is_active: true,
      days: [1, 2, 3, 4, 5],
      starts_at: '13:00',
      ends_at: '16:00',
      starts_on: null,
      ends_on: null,
      translations: { gl: NO_TEXTS, en: NO_TEXTS, pt: NO_TEXTS },
      courses: [
        {
          name: 'Primero',
          options: [
            { variant_id: 'v1', price_delta_cents: 0 },
            { variant_id: 'v2', price_delta_cents: 150 },
          ],
        },
        { name: 'Segundo', options: [{ variant_id: 'v1', price_delta_cents: 0 }] },
      ],
    })
  })

  it('keeps the description and a menu that is off', () => {
    expect(toBundleInput(form({ description: 'Con café', isActive: false }))).toMatchObject({
      description: 'Con café',
      is_active: false,
    })
  })
})

describe('daysText', () => {
  it.each([
    [[1, 2, 3, 4, 5], 'Lun–Vie'],
    [[6, 7], 'Sáb–Dom'],
    [[1, 2, 3, 4, 5, 6, 7], 'Todos los días'],
    [[4], 'Jue'],
    [[1, 3], 'Lun, Mié'],
    [[3, 1], 'Lun, Mié'],
    [[2, 5, 6, 7], 'Mar, Vie, Sáb, Dom'],
  ])('writes %j as %s', (days, text) => {
    expect(daysText(days)).toBe(text)
  })
})

describe('the days', () => {
  it('shortens Monday to Thursday', () => {
    expect(daysText([4, 1, 3, 2])).toBe('Lun–Jue')
  })

  it('adds a choice only for days that are not in the list', () => {
    const usual = dayChoicesFor([1, 2, 3, 4])
    expect(usual).toContainEqual({ label: 'Lunes a jueves', days: [1, 2, 3, 4] })
    expect(dayChoicesFor([3, 1])).toEqual([...usual, { label: 'Lun, Mié', days: [1, 3] }])
  })
})
