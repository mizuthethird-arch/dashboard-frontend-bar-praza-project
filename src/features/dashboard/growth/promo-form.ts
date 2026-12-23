import { euros, parseEuros } from '../payments/bill-form'
import { shiftDate, shortDay } from '../reports/business-date'
import { fromMadridLocal, madridLocal } from '../timeclock/format'
import type { NewPromo, Promo } from './growth-api'

export type PromoForm = {
  code: string
  kind: NewPromo['kind']
  value: string
  minBasket: string
  from: string
  to: string
  maxUses: string
  perCustomer: string
}

export const EMPTY_PROMO: PromoForm = {
  code: '',
  kind: 'percent',
  value: '',
  minBasket: '',
  from: '',
  to: '',
  maxUses: '',
  perCustomer: '',
}

const CODE = /^[A-Za-z0-9_-]{3,40}$/
const WHOLE = /^[1-9]\d{0,5}$/
const MAX_PERCENT = 100

const wholeOf = (text: string) => (WHOLE.test(text.trim()) ? Number(text.trim()) : undefined)

/** The promotion a form describes, or the words for what is wrong with it. */
export function promoOf(form: PromoForm): NewPromo | string {
  if (!CODE.test(form.code.trim()))
    return 'El código lleva de 3 a 40 letras y números, sin espacios.'
  const value = form.kind === 'percent' ? wholeOf(form.value) : parseEuros(form.value)
  if (!value) return 'Escribe el valor del descuento.'
  if (form.kind === 'percent' && value > MAX_PERCENT) return 'El porcentaje no puede pasar de 100.'
  const minBasket = form.minBasket.trim() ? parseEuros(form.minBasket) : 0
  if (minBasket === null) return 'Escribe el pedido mínimo en euros, o déjalo vacío.'
  if (form.from && form.to && form.to < form.from) return 'El código acaba antes de empezar.'
  const maxUses = form.maxUses.trim() ? wholeOf(form.maxUses) : null
  const perCustomer = form.perCustomer.trim() ? wholeOf(form.perCustomer) : null
  if (maxUses === undefined || perCustomer === undefined) {
    return 'Los usos son un número entero, o vacío si no hay límite.'
  }
  return {
    code: form.code.trim().toUpperCase(),
    kind: form.kind,
    value,
    min_basket_cents: minBasket,
    starts_at: form.from ? fromMadridLocal(`${form.from}T00:00`) : null,
    ends_at: form.to ? fromMadridLocal(`${shiftDate(form.to, 1)}T00:00`) : null,
    max_redemptions: maxUses,
    per_customer_limit: perCustomer,
  }
}

export const discountText = (promo: Promo) =>
  promo.kind === 'percent' ? `${promo.value} %` : euros(promo.value)

const startDay = (at: string) => shortDay(madridLocal(at).slice(0, 10))
/** The last day of a code: its end is the midnight after it. */
const endDay = (at: string) => startDay(new Date(Date.parse(at) - 1).toISOString())

export function datesText({ starts_at: from, ends_at: to }: Promo): string {
  if (from && to) return `${startDay(from)} a ${endDay(to)}`
  if (from) return `desde ${startDay(from)}`
  return to ? `hasta ${endDay(to)}` : 'sin fin'
}

export function promoState(promo: Promo, now: Date): string {
  if (promo.max_redemptions !== null && promo.redemptions >= promo.max_redemptions) return 'Agotado'
  if (promo.ends_at && Date.parse(promo.ends_at) <= now.getTime()) return 'Terminado'
  if (promo.starts_at && Date.parse(promo.starts_at) > now.getTime()) return 'Programado'
  return 'Activo'
}
