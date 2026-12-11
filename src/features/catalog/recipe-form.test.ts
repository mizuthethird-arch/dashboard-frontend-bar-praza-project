import { describe, expect, it } from 'vitest'
import { recipeAmount, recipeProblem, toRecipeLines, toRecipeRows } from './recipe-form'

describe('recipe form', () => {
  it('shows each quantity in grams, millilitres or pieces', () => {
    expect(recipeAmount(250_000)).toBe('250')
    expect(recipeAmount(1_500)).toBe('1,5')
  })

  it('turns saved lines into rows and keeps only the prices that still exist', () => {
    const lines = [
      {
        variant_id: 'v1',
        stock_item_id: 'i1',
        name: 'Pulpo',
        unit: 'g' as const,
        quantity_milli: 250_000,
      },
      {
        variant_id: 'gone',
        stock_item_id: 'i1',
        name: 'Pulpo',
        unit: 'g' as const,
        quantity_milli: 1,
      },
    ]
    expect(toRecipeRows(lines, ['v1'])).toEqual([{ variantId: 'v1', itemId: 'i1', amount: '250' }])
  })

  it('turns rows into lines in thousandths', () => {
    expect(
      toRecipeLines([
        { variantId: 'v1', itemId: 'i1', amount: '250' },
        { variantId: 'v1', itemId: 'i2', amount: '0,5' },
      ]),
    ).toEqual([
      { variant_id: 'v1', stock_item_id: 'i1', quantity_milli: 250_000 },
      { variant_id: 'v1', stock_item_id: 'i2', quantity_milli: 500 },
    ])
  })

  it('never sends a quantity it cannot read', () => {
    expect(toRecipeLines([{ variantId: 'v1', itemId: 'i1', amount: 'x' }])[0]?.quantity_milli).toBe(
      0,
    )
  })

  it('accepts a complete recipe and an empty one', () => {
    expect(recipeProblem([{ variantId: 'v1', itemId: 'i1', amount: '250' }])).toBeNull()
    expect(recipeProblem([])).toBeNull()
  })

  it.each([
    [
      'a row without an item',
      [{ variantId: 'v1', itemId: '', amount: '1' }],
      'Elige un artículo de stock en cada fila.',
    ],
    [
      'a zero amount',
      [{ variantId: 'v1', itemId: 'i1', amount: '0' }],
      'La cantidad es un número mayor que 0, como 250 o 0,5.',
    ],
    [
      'letters',
      [{ variantId: 'v1', itemId: 'i1', amount: 'mucho' }],
      'La cantidad es un número mayor que 0, como 250 o 0,5.',
    ],
    [
      'the same item twice in one price',
      [
        { variantId: 'v1', itemId: 'i1', amount: '1' },
        { variantId: 'v1', itemId: 'i1', amount: '2' },
      ],
      'Cada artículo va una sola vez en cada precio.',
    ],
  ])('refuses %s', (_name, rows, message) => {
    expect(recipeProblem(rows)).toBe(message)
  })

  it('allows the same item in two prices', () => {
    expect(
      recipeProblem([
        { variantId: 'v1', itemId: 'i1', amount: '1' },
        { variantId: 'v2', itemId: 'i1', amount: '2' },
      ]),
    ).toBeNull()
  })
})
