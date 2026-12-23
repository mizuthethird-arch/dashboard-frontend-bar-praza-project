import { euro } from '../dashboard/format'
import { daysText, sameDays } from './bundle-form'
import type { CartaCategory } from './carta-api'
import { formatEuros, parseEuros } from './dish-form'
import { CHANNELS, type OfferWindow, type OrderChannel } from './offers'
import type { MenuSize, PriceRule, PriceRuleInput, RuleKind, RuleScope } from './price-rules-api'

/** A price rule as it is typed. */
export type RuleForm = {
  id?: string
  name: string
  kind: RuleKind
  value: string
  /** The scope and the id of what it applies to, such as "category:c1", or "all". */
  target: string
  days: number[]
  channels: OrderChannel[]
  startsAt: string
  /** 00:00 is the end of the day. */
  endsAt: string
}

export type TargetOption = { value: string; label: string }

export const ALL_TARGET = 'all'
export const WHOLE_DAY = { startsAt: '00:00', endsAt: '00:00' }
export const USUAL_HOURS = { startsAt: '12:00', endsAt: '14:00' }
const MAX_CENTS = 1_000_000

export const KIND_CHOICES: { kind: RuleKind; label: string }[] = [
  { kind: 'percent', label: 'Porcentaje de descuento' },
  { kind: 'amount', label: 'Importe de descuento' },
  { kind: 'fixed', label: 'Precio fijo' },
]
export const VALUE_EXAMPLES: Record<RuleKind, string> = {
  percent: '20 %',
  amount: '3,00',
  fixed: '2,00',
}

const CHANNEL_CHOICES: { label: string; channels: OrderChannel[] }[] = [
  { label: 'Todos', channels: [...CHANNELS] },
  { label: 'Barra y mesa', channels: ['bar', 'table'] },
  { label: 'Solo app', channels: ['app'] },
]
const CHANNEL_NAMES = { bar: 'barra', table: 'mesa', phone: 'teléfono', app: 'app' }
const DAY_PLURALS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos']
const LIST = new Intl.ListFormat('es', { type: 'conjunction' })

const inOrder = (channels: OrderChannel[]) =>
  CHANNELS.filter((channel) => channels.includes(channel))

export const channelsKey = (channels: OrderChannel[]) => inOrder(channels).join()

/** The channels in short: "Todos", "Solo app", "Barra, mesa". */
export function channelsText(channels: OrderChannel[]): string {
  if (channels.length === CHANNELS.length) return 'Todos'
  if (channelsKey(channels) === 'app') return 'Solo app'
  const text = inOrder(channels)
    .map((channel) => CHANNEL_NAMES[channel])
    .join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The channels offered in the form, plus the ones it has when they are another combination. */
export const channelChoicesFor = (channels: OrderChannel[]) =>
  CHANNEL_CHOICES.some((choice) => channelsKey(choice.channels) === channelsKey(channels))
    ? CHANNEL_CHOICES
    : [...CHANNEL_CHOICES, { label: channelsText(channels), channels: inOrder(channels) }]

/** What the rule changes: "−20 %", "−3,00 €", "2,00 € fijo". */
export function changeText({ kind, value }: Pick<PriceRule, 'kind' | 'value'>): string {
  if (kind === 'percent') return `−${value} %`
  return kind === 'amount' ? `−${euro(value)}` : `${euro(value)} fijo`
}

/** When the rule runs: "Sáb–Dom · 12:00–14:00". */
export function whenText({ days, starts_at, ends_at }: OfferWindow): string {
  const isWholeDay = starts_at === '00:00' && ends_at === '24:00'
  return `${daysText(days)} · ${isWholeDay ? 'todo el día' : `${starts_at}–${ends_at}`}`
}

export const emptyRule = (): RuleForm => ({
  name: '',
  kind: 'percent',
  value: '',
  target: ALL_TARGET,
  days: [6, 7],
  channels: [...CHANNELS],
  ...USUAL_HOURS,
})

const targetOf = (scope: RuleScope, id: string | null) => (id === null ? scope : `${scope}:${id}`)

export const ruleFormOf = (rule: PriceRule): RuleForm => ({
  id: rule.id,
  name: rule.name,
  kind: rule.kind,
  value: rule.kind === 'percent' ? `${rule.value} %` : formatEuros(rule.value),
  target: targetOf(rule.scope, rule.target_id),
  days: rule.days,
  channels: rule.channels,
  startsAt: rule.starts_at,
  endsAt: rule.ends_at === '24:00' ? '00:00' : rule.ends_at,
})

/** The value as the API takes it, or null when it is not valid for its kind. */
function valueOf({ kind, value }: RuleForm): number | null {
  const text = value.replace(kind === 'percent' ? '%' : '€', '').trim()
  if (kind === 'percent') {
    const percent = /^\d{1,3}$/.test(text) ? Number(text) : 0
    return percent >= 1 && percent <= 100 ? percent : null
  }
  const cents = parseEuros(text) ?? 0
  return cents >= 1 && cents <= MAX_CENTS ? cents : null
}

const endOf = (form: RuleForm) => (form.endsAt === '00:00' ? '24:00' : form.endsAt)
const hasHours = (form: RuleForm) => form.startsAt !== '' && endOf(form) > form.startsAt

/** The first thing to correct in the rule, or null when it can be saved. */
export function ruleProblem(form: RuleForm): string | null {
  if (form.name.trim() === '') return 'Escribe el nombre de la regla.'
  if (valueOf(form) === null)
    return form.kind === 'percent'
      ? 'El porcentaje es un número entero de 1 a 100, como 20.'
      : 'El valor es un importe en euros mayor que 0 y de 10.000 como máximo, como 2,50.'
  if (!hasHours(form)) return 'La hora de fin tiene que ser posterior a la de inicio.'
  return null
}

function readTarget(target: string): { scope: RuleScope; id: string | null } {
  const [scope, id] = target.split(':')
  return { scope: scope as RuleScope, id: id ?? null }
}

export function toRuleInput(form: RuleForm, isActive: boolean): PriceRuleInput {
  const { scope, id } = readTarget(form.target)
  return {
    name: form.name.trim(),
    kind: form.kind,
    value: valueOf(form) ?? 0,
    scope,
    target_id: id,
    days: form.days,
    starts_at: form.startsAt,
    ends_at: endOf(form),
    channels: form.channels,
    is_active: isActive,
  }
}

/** Everything a rule can apply to. The sizes of a dish are listed when it has several. */
export function targetGroups(
  categories: CartaCategory[],
  sizes: MenuSize[],
): { title: string; options: TargetOption[] }[] {
  const dishes = [...new Map(sizes.map((size) => [size.dishId, size.dishName]))]
  const hasSeveral = (dishId: string) => sizes.filter((size) => size.dishId === dishId).length > 1
  return [
    {
      title: 'Categorías',
      options: categories.map(({ id, name }) => ({
        value: targetOf('category', id),
        label: name,
      })),
    },
    {
      title: 'Platos',
      options: dishes.map(([id, name]) => ({ value: targetOf('product', id), label: name })),
    },
    {
      title: 'Tamaños',
      options: sizes
        .filter((size) => hasSeveral(size.dishId))
        .map((size) => ({
          value: targetOf('variant', size.id),
          label: `${size.dishName} · ${size.name}`,
        })),
    },
  ]
}

/** What the rule applies to, also when it is no longer on the menu. */
export function targetText(rule: PriceRule, options: TargetOption[]): string {
  if (rule.scope === 'all') return 'Toda la carta'
  const target = targetOf(rule.scope, rule.target_id)
  const known = options.find((option) => option.value === target)
  return known?.label ?? `${rule.target_name ?? 'Eliminado'} (fuera de carta)`
}

function offerPrice(kind: RuleKind, value: number, price: number): number {
  if (kind === 'fixed') return value
  if (kind === 'amount') return Math.max(0, price - value)
  return Math.round((price * (100 - value)) / 100)
}

function periodText(form: RuleForm): string {
  const days = DAY_PLURALS.filter((_, index) => form.days.includes(index + 1))
  const when = sameDays(form.days, [1, 2, 3, 4, 5, 6, 7])
    ? 'todos los días'
    : `los ${LIST.format(days)}`
  if (form.startsAt === '00:00' && form.endsAt === '00:00') return `${when}, todo el día`
  return `${when} de ${form.startsAt} a ${endOf(form)}`
}

export type RulePreview = { name: string; before: number; after: number; period: string }

/** The first size the rule makes cheaper. Null while the form is unfinished, 'none' without any. */
export function rulePreview(
  form: RuleForm,
  categories: CartaCategory[],
  sizes: MenuSize[],
): RulePreview | 'none' | null {
  const value = valueOf(form)
  if (value === null || !hasHours(form)) return null
  const { scope, id } = readTarget(form.target)
  const slug = categories.find((category) => category.id === id)?.slug
  const isAffected = (size: MenuSize) =>
    scope === 'all' ||
    (scope === 'category' && size.category === slug) ||
    (scope === 'product' && size.dishId === id) ||
    (scope === 'variant' && size.id === id)
  const size = sizes.find(
    (item) => isAffected(item) && offerPrice(form.kind, value, item.price_cents) < item.price_cents,
  )
  if (!size) return 'none'
  const isOnly = sizes.filter((item) => item.dishId === size.dishId).length === 1
  return {
    name: isOnly ? size.dishName : `${size.dishName} · ${size.name}`,
    before: size.price_cents,
    after: offerPrice(form.kind, value, size.price_cents),
    period: periodText(form),
  }
}
