import { describe, expect, it } from 'vitest'
import {
  changeText,
  channelChoicesFor,
  channelsText,
  emptyRule,
  ruleFormOf,
  rulePreview,
  ruleProblem,
  targetGroups,
  targetText,
  toRuleInput,
  whenText,
  type RuleForm,
} from './price-rule-form'
import type { PriceRule, PriceRuleInput } from './price-rules-api'

const INPUT: PriceRuleInput = {
  name: 'Hora del vermú',
  kind: 'percent',
  value: 20,
  scope: 'category',
  target_id: 'c2',
  days: [6, 7],
  starts_at: '12:00',
  ends_at: '14:00',
  channels: ['bar', 'table'],
  is_active: true,
}
const RULE: PriceRule = { ...INPUT, id: 'r1', target_name: 'Vermú y cócteles' }
const CATEGORIES = [
  { id: 'c1', slug: 'raciones', name: 'Raciones', sort: 0, count: 1 },
  { id: 'c2', slug: 'vermu', name: 'Vermú y cócteles', sort: 1, count: 1 },
]
const PULPO = { dishId: 'd1', dishName: 'Pulpo', category: 'raciones' }
const SIZES = [
  { id: 'v1', name: 'Media', price_cents: 1100, ...PULPO },
  { id: 'v2', name: 'Ración', price_cents: 1900, ...PULPO },
  {
    id: 'v3',
    name: 'Copa',
    price_cents: 300,
    dishId: 'd2',
    dishName: 'Vermú de grifo',
    category: 'vermu',
  },
]
const form = (extra: Partial<RuleForm> = {}): RuleForm => ({ ...ruleFormOf(RULE), ...extra })
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

const PERCENT = 'El porcentaje es un número entero de 1 a 100, como 20.'
const EUROS = 'El valor es un importe en euros mayor que 0 y de 10.000 como máximo, como 2,50.'
const HOURS = 'La hora de fin tiene que ser posterior a la de inicio.'

describe('the texts of a rule', () => {
  it('writes the change of each kind', () => {
    expect(changeText({ kind: 'percent', value: 20 })).toBe('−20 %')
    expect(plain(changeText({ kind: 'amount', value: 300 }))).toBe('−3,00 €')
    expect(plain(changeText({ kind: 'fixed', value: 200 }))).toBe('2,00 € fijo')
  })

  it('writes the days and the hours', () => {
    expect(whenText(RULE)).toBe('Sáb–Dom · 12:00–14:00')
    expect(whenText({ ...RULE, days: [2], starts_at: '00:00', ends_at: '24:00' })).toBe(
      'Mar · todo el día',
    )
    expect(whenText({ ...RULE, starts_at: '20:00', ends_at: '24:00' })).toBe(
      'Sáb–Dom · 20:00–24:00',
    )
  })

  it('writes the channels', () => {
    expect(channelsText(['app', 'phone', 'table', 'bar'])).toBe('Todos')
    expect(channelsText(['table', 'bar'])).toBe('Barra, mesa')
    expect(channelsText(['app'])).toBe('Solo app')
    expect(channelsText(['phone'])).toBe('Teléfono')
  })

  it('adds a channel choice only for another combination', () => {
    const usual = channelChoicesFor(['table', 'bar'])
    expect(usual.map((choice) => choice.label)).toEqual(['Todos', 'Barra y mesa', 'Solo app'])
    expect(channelChoicesFor(['app', 'bar'])).toEqual([
      ...usual,
      { label: 'Barra, app', channels: ['bar', 'app'] },
    ])
  })
})

describe('ruleProblem', () => {
  it.each<[string, Partial<RuleForm>]>([
    ['a percentage', {}],
    ['a percentage without the sign', { value: '100' }],
    ['an amount', { kind: 'amount', value: '3' }],
    ['a price with the euro sign', { kind: 'fixed', value: '2,50 €' }],
    ['the highest amount', { kind: 'fixed', value: '10000' }],
    ['an end at midnight', { endsAt: '00:00' }],
    ['the whole day', { startsAt: '00:00', endsAt: '00:00' }],
  ])('accepts %s', (_name, extra) => {
    expect(ruleProblem(form(extra))).toBeNull()
  })

  it.each<[string, Partial<RuleForm>, string]>([
    ['a blank name', { name: ' ' }, 'Escribe el nombre de la regla.'],
    ['no percentage', { value: '' }, PERCENT],
    ['0 %', { value: '0' }, PERCENT],
    ['101 %', { value: '101' }, PERCENT],
    ['a percentage with decimals', { value: '12,5' }, PERCENT],
    ['a negative percentage', { value: '-5' }, PERCENT],
    ['no amount', { kind: 'amount', value: '' }, EUROS],
    ['an amount of 0', { kind: 'amount', value: '0' }, EUROS],
    ['a percentage as an amount', { kind: 'amount', value: '20 %' }, EUROS],
    ['a price over the maximum', { kind: 'fixed', value: '10000,01' }, EUROS],
    ['an end before the start', { startsAt: '15:00' }, HOURS],
    ['an end equal to the start', { startsAt: '14:00' }, HOURS],
    ['no start', { startsAt: '' }, HOURS],
    ['no end', { endsAt: '' }, HOURS],
  ])('refuses %s', (_name, extra, message) => {
    expect(ruleProblem(form(extra))).toBe(message)
  })
})

describe('toRuleInput', () => {
  it.each<[string, Partial<PriceRule>]>([
    ['a category', {}],
    ['the whole carta', { scope: 'all', target_id: null }],
    ['a size', { scope: 'variant', target_id: 'v1', kind: 'fixed', value: 250 }],
    ['the whole day', { starts_at: '00:00', ends_at: '24:00', kind: 'amount', value: 5 }],
  ])('gives back a saved rule for %s', (_label, extra) => {
    expect(toRuleInput(ruleFormOf({ ...RULE, ...extra }), true)).toEqual({ ...INPUT, ...extra })
  })

  it('trims the name and takes the state', () => {
    expect(toRuleInput(form({ name: ' Vermú ' }), false)).toMatchObject({
      name: 'Vermú',
      is_active: false,
    })
  })

  it('starts a new rule for every channel and the whole carta', () => {
    expect(toRuleInput({ ...emptyRule(), name: 'x', value: '10' }, true)).toMatchObject({
      scope: 'all',
      target_id: null,
      channels: ['bar', 'table', 'phone', 'app'],
    })
  })
})

describe('the targets', () => {
  const groups = targetGroups(CATEGORIES, SIZES)
  const options = groups.flatMap((group) => group.options)

  it('offers categories, dishes, and the sizes of a dish with several', () => {
    expect(groups).toEqual([
      {
        title: 'Categorías',
        options: [
          { value: 'category:c1', label: 'Raciones' },
          { value: 'category:c2', label: 'Vermú y cócteles' },
        ],
      },
      {
        title: 'Platos',
        options: [
          { value: 'product:d1', label: 'Pulpo' },
          { value: 'product:d2', label: 'Vermú de grifo' },
        ],
      },
      {
        title: 'Tamaños',
        options: [
          { value: 'variant:v1', label: 'Pulpo · Media' },
          { value: 'variant:v2', label: 'Pulpo · Ración' },
        ],
      },
    ])
  })

  it('names the target, also one that left the carta', () => {
    const gone = { ...RULE, scope: 'product' as const, target_id: 'd9' }
    expect(targetText(RULE, options)).toBe('Vermú y cócteles')
    expect(targetText({ ...RULE, scope: 'all', target_id: null }, options)).toBe('Toda la carta')
    expect(targetText({ ...gone, target_name: 'Flan' }, options)).toBe('Flan (fuera de carta)')
    expect(targetText({ ...gone, target_name: null }, options)).toBe('Eliminado (fuera de carta)')
  })
})

describe('rulePreview', () => {
  const preview = (extra: Partial<RuleForm> = {}) => rulePreview(form(extra), CATEGORIES, SIZES)

  it('shows the first dish of the category with both prices and when', () => {
    expect(preview()).toEqual({
      name: 'Vermú de grifo',
      before: 300,
      after: 240,
      period: 'los sábados y domingos de 12:00 a 14:00',
    })
  })

  it.each<[string, Partial<RuleForm>, object]>([
    ['the whole carta', { target: 'all' }, { name: 'Pulpo · Media', after: 880 }],
    ['a dish', { target: 'product:d1' }, { name: 'Pulpo · Media', after: 880 }],
    ['a size', { target: 'variant:v2' }, { name: 'Pulpo · Ración', after: 1520 }],
    ['a fixed price', { kind: 'fixed', value: '2' }, { after: 200 }],
    ['an amount', { kind: 'amount', value: '0,50' }, { after: 250 }],
    ['an amount over the price', { kind: 'amount', value: '9' }, { after: 0 }],
    ['cents that are rounded', { value: '33', target: 'variant:v2' }, { after: 1273 }],
    ['the rounding up', { value: '15', target: 'variant:v1' }, { after: 935 }],
    [
      'the first dish that gets cheaper',
      { kind: 'fixed', value: '12', target: 'all' },
      { name: 'Pulpo · Ración', after: 1200 },
    ],
  ])('works for %s', (_name, extra, expected) => {
    expect(preview(extra)).toMatchObject(expected)
  })

  it.each<[Partial<RuleForm>, string]>([
    [
      { days: [1, 2, 3, 4, 5, 6, 7], startsAt: '00:00', endsAt: '00:00' },
      'todos los días, todo el día',
    ],
    [{ days: [2], endsAt: '00:00' }, 'los martes de 12:00 a 24:00'],
    [{ days: [5, 1, 3] }, 'los lunes, miércoles y viernes de 12:00 a 14:00'],
  ])('says when: %o', (extra, period) => {
    expect(preview(extra)).toMatchObject({ period })
  })

  it('says when no dish gets cheaper', () => {
    expect(preview({ kind: 'fixed', value: '3' })).toBe('none')
    expect(preview({ target: 'product:gone' })).toBe('none')
    expect(preview({ target: 'category:gone' })).toBe('none')
  })

  it('waits for a value and the hours', () => {
    expect(preview({ value: '' })).toBeNull()
    expect(preview({ endsAt: '' })).toBeNull()
  })
})
