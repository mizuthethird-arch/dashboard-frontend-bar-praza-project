import { describe, expect, it } from 'vitest'
import {
  differenceText,
  MAX_COUNTED_CENTS,
  MAX_FLOAT_CENTS,
  parseOpeningFloat,
  parseCount,
  shiftRefusalText,
  signedEuros,
} from './shift-form'

describe('parseOpeningFloat', () => {
  it.each([
    ['250', 25000],
    ['250,50', 25050],
    ['0', 0],
    ['  10.5 ', 1050],
    ['10000', MAX_FLOAT_CENTS],
  ])('reads %s as %i cents', (text, cents) => {
    expect(parseOpeningFloat(text)).toBe(cents)
  })

  it.each(['', 'abc', '-5', '1,234', '10000,01', '10001', '1e3'])('refuses "%s"', (text) => {
    expect(parseOpeningFloat(text)).toBeNull()
  })
})

describe('parseCount', () => {
  it('reads cash counted in euros, up to the highest count', () => {
    expect(parseCount('851,20')).toBe(85120)
    expect(parseCount('0')).toBe(0)
    expect(parseCount('999999')).toBeLessThanOrEqual(MAX_COUNTED_CENTS)
  })

  it.each(['', '-1', 'x', '1,999'])('refuses "%s"', (text) => {
    expect(parseCount(text)).toBeNull()
  })
})

describe('signedEuros', () => {
  it('puts a sign on what is not zero', () => {
    expect(signedEuros(-420)).toBe('−4,20 €')
    expect(signedEuros(350)).toBe('+3,50 €')
    expect(signedEuros(0)).toBe('0,00 €')
  })
})

describe('differenceText', () => {
  it('says what is missing, what is over and when it matches', () => {
    expect(differenceText(-420)).toBe('Faltan 4,20 €.')
    expect(differenceText(350)).toBe('Sobran 3,50 €.')
    expect(differenceText(0)).toBe('Cuadra.')
  })
})

describe('shiftRefusalText', () => {
  it.each([
    ['shift_already_open', 'Ya hay un turno abierto, o ese día ya tuvo su turno.'],
    ['note_required', 'La cuenta no cuadra: escribe el motivo de la diferencia.'],
    ['shift_closed', 'Ese turno ya estaba cerrado.'],
    ['not_found', 'Ese turno ya no existe. Recarga la consola.'],
    ['validation_error', 'Revisa los importes y el motivo (de 3 a 200 letras).'],
    ['network', 'No se pudo hacer. Inténtalo de nuevo.'],
    ['anything_else', 'No se pudo hacer. Inténtalo de nuevo.'],
  ])('words %s', (code, text) => {
    expect(shiftRefusalText(code)).toBe(text)
  })
})
