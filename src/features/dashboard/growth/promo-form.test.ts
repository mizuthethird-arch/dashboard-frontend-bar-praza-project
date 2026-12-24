import { describe, expect, it } from 'vitest'
import type { Promo } from './growth-api'
import { datesText, discountText, EMPTY_PROMO, promoOf, promoState } from './promo-form'

const FORM = { ...EMPTY_PROMO, code: 'derbi10', value: '10' }
const PROMO: Promo = {
  id: 'p1',
  code: 'DERBI10',
  kind: 'percent',
  value: 10,
  min_basket_cents: 0,
  starts_at: null,
  ends_at: null,
  max_redemptions: null,
  per_customer_limit: null,
  redemptions: 0,
}

describe('the promo form', () => {
  it('makes a percent code without limits', () => {
    expect(promoOf(FORM)).toEqual({
      code: 'DERBI10',
      kind: 'percent',
      value: 10,
      min_basket_cents: 0,
      starts_at: null,
      ends_at: null,
      max_redemptions: null,
      per_customer_limit: null,
    })
  })

  it('makes an amount code with every limit, valid until the end of its last day', () => {
    const form = {
      ...FORM,
      kind: 'fixed' as const,
      value: '2,50',
      minBasket: '15',
      from: '2026-12-24',
      to: '2026-12-26',
      maxUses: '100',
      perCustomer: '1',
    }
    expect(promoOf(form)).toMatchObject({
      value: 250,
      min_basket_cents: 1500,
      starts_at: '2026-12-23T23:00:00.000Z',
      ends_at: '2026-12-26T23:00:00.000Z',
      max_redemptions: 100,
      per_customer_limit: 1,
    })
  })

  it.each([
    [{ code: 'a b' }, /de 3 a 40/],
    [{ value: '0' }, /valor del descuento/],
    [{ kind: 'fixed' as const, value: 'x' }, /valor del descuento/],
    [{ value: '101' }, /no puede pasar de 100/],
    [{ minBasket: 'x' }, /pedido mínimo/],
    [{ from: '2026-12-24', to: '2026-12-23' }, /acaba antes/],
    [{ maxUses: '1.5' }, /número entero/],
    [{ perCustomer: '-1' }, /número entero/],
  ])('refuses %o', (over, words) => {
    expect(promoOf({ ...FORM, ...over })).toMatch(words)
  })
})

describe('the words of a promo', () => {
  const from = '2026-12-23T23:00:00.000Z'
  const to = '2026-12-26T23:00:00.000Z'

  it('tells the discount and the dates', () => {
    expect(discountText(PROMO)).toBe('10 %')
    expect(discountText({ ...PROMO, kind: 'fixed', value: 250 })).toBe('2,50 €')
    expect(datesText(PROMO)).toBe('sin fin')
    expect(datesText({ ...PROMO, starts_at: from })).toBe('desde jue 24 dic')
    expect(datesText({ ...PROMO, ends_at: to })).toBe('hasta sáb 26 dic')
    expect(datesText({ ...PROMO, starts_at: from, ends_at: to })).toBe('jue 24 dic a sáb 26 dic')
  })

  it('tells the state', () => {
    const at = (day: string) => new Date(`2026-12-${day}T12:00:00.000Z`)
    const dated = { ...PROMO, starts_at: from, ends_at: to }
    expect(promoState(PROMO, at('23'))).toBe('Activo')
    expect(promoState(dated, at('23'))).toBe('Programado')
    expect(promoState(dated, at('25'))).toBe('Activo')
    expect(promoState(dated, at('28'))).toBe('Terminado')
    expect(promoState({ ...dated, max_redemptions: 5, redemptions: 5 }, at('25'))).toBe('Agotado')
  })
})
