import { describe, expect, it } from 'vitest'
import { phoneCards } from './phone-cards'

describe('phoneCards', () => {
  it('marks the table and names each column in order', () => {
    expect(phoneCards(['Nombre', 'Último pedido'])).toEqual({
      'data-phone-cards': '',
      style: { '--h1': '"Nombre"', '--h2': '"Último pedido"' },
    })
  })

  it('gives no label to an empty heading or to the actions, and keeps the count', () => {
    expect(phoneCards(['', 'Estado', 'Acciones']).style).toEqual({
      '--h1': '""',
      '--h2': '"Estado"',
      '--h3': '""',
    })
  })

  it.each([
    ['a double quote', 'El "bar"', '"El \\"bar\\""'],
    ['a backslash', 'A\\B', '"A\\\\B"'],
  ])('escapes %s', (_case, heading, label) => {
    expect(phoneCards([heading]).style).toEqual({ '--h1': label })
  })

  it('has no labels without headings', () => {
    expect(phoneCards([])).toEqual({ 'data-phone-cards': '', style: {} })
  })
})
