import type { Bundle, BundleInput, BundleLocale } from './bundles-api'
import { formatEuros, parseEuros, parseSupplement } from './dish-form'

export const MAX_COURSES = 8
export const MAX_COURSE_OPTIONS = 20

/** The languages a combo is translated to, as they are named in the labels. */
export const BUNDLE_LANGUAGES: { locale: BundleLocale; title: string; name: string }[] = [
  { locale: 'gl', title: 'Galego', name: 'galego' },
  { locale: 'en', title: 'Inglés', name: 'inglés' },
  { locale: 'pt', title: 'Portugués', name: 'portugués' },
]

const perLanguage = <T>(valueOf: (locale: BundleLocale) => T): Record<BundleLocale, T> => ({
  gl: valueOf('gl'),
  en: valueOf('en'),
  pt: valueOf('pt'),
})

export type CourseForm = {
  name: string
  names: Record<BundleLocale, string>
  options: { variantId: string; price: string }[]
}

/** A combo as it is typed. */
export type BundleForm = {
  id?: string
  name: string
  price: string
  days: number[]
  startsAt: string
  endsAt: string
  startsOn: string
  endsOn: string
  isActive: boolean
  description: string
  texts: Record<BundleLocale, { name: string; description: string }>
  courses: CourseForm[]
}

const DAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MONDAY_TO_THURSDAY = [1, 2, 3, 4]
const WORKDAYS = [1, 2, 3, 4, 5]
const WEEKEND = [6, 7]
const EVERY_DAY = [...WORKDAYS, ...WEEKEND]

/** The days offered in the form. */
const DAY_CHOICES: { label: string; days: number[] }[] = [
  { label: 'Todos los días', days: EVERY_DAY },
  { label: 'Lunes a viernes', days: WORKDAYS },
  { label: 'Lunes a jueves', days: MONDAY_TO_THURSDAY },
  { label: 'Sábado y domingo', days: WEEKEND },
  ...['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'].map(
    (day, index) => ({ label: `Solo ${day}`, days: [index + 1] }),
  ),
]

export const sameDays = (a: number[], b: number[]) => [...a].sort().join() === [...b].sort().join()

/** The days in short: "Lun–Vie", "Todos los días", "Lun, Mié". */
export function daysText(days: number[]): string {
  if (sameDays(days, EVERY_DAY)) return 'Todos los días'
  if (sameDays(days, WORKDAYS)) return 'Lun–Vie'
  if (sameDays(days, MONDAY_TO_THURSDAY)) return 'Lun–Jue'
  if (sameDays(days, WEEKEND)) return 'Sáb–Dom'
  return [...days]
    .sort()
    .map((day) => DAY_NAMES[day - 1])
    .join(', ')
}

/** The days offered in the form, plus the ones it has when they are another combination. */
export const dayChoicesFor = (days: number[]) =>
  DAY_CHOICES.some((choice) => sameDays(choice.days, days))
    ? DAY_CHOICES
    : [...DAY_CHOICES, { label: daysText(days), days: [...days].sort() }]

export const emptyCourse = (): CourseForm => ({
  name: '',
  names: perLanguage(() => ''),
  options: [{ variantId: '', price: '' }],
})

export const emptyBundle = (): BundleForm => ({
  name: '',
  price: '',
  days: WORKDAYS,
  startsAt: '13:00',
  endsAt: '16:00',
  startsOn: '',
  endsOn: '',
  isActive: true,
  description: '',
  texts: perLanguage(() => ({ name: '', description: '' })),
  courses: [],
})

export const bundleFormOf = (bundle: Bundle): BundleForm => ({
  id: bundle.id,
  name: bundle.name,
  price: formatEuros(bundle.price_cents),
  days: bundle.days,
  startsAt: bundle.starts_at,
  endsAt: bundle.ends_at,
  startsOn: bundle.starts_on ?? '',
  endsOn: bundle.ends_on ?? '',
  isActive: bundle.is_active,
  description: bundle.description ?? '',
  texts: perLanguage((locale) => ({
    name: bundle.translations[locale].name ?? '',
    description: bundle.translations[locale].description ?? '',
  })),
  courses: bundle.courses.map((course, index) => ({
    name: course.name,
    names: perLanguage((locale) => bundle.translations[locale].courses[index] ?? ''),
    options: course.options.map((option) => ({
      variantId: option.variant_id,
      price: formatEuros(option.price_delta_cents),
    })),
  })),
})

const hasRepeated = (values: string[]) => new Set(values).size < values.length

/** The first thing to correct in the combo, or null when it can be saved. */
export function bundleProblem(form: BundleForm): string | null {
  if (form.name.trim() === '') return 'Escribe el nombre del menú.'
  if (!parseEuros(form.price)) return 'El precio es un importe en euros mayor que 0, como 13,50.'
  if (form.startsAt === '' || form.endsAt <= form.startsAt)
    return 'La hora de fin tiene que ser posterior a la de inicio.'
  if (form.startsOn !== '' && form.endsOn !== '' && form.endsOn < form.startsOn)
    return 'El último día no puede ser anterior al primero.'
  if (form.courses.length === 0) return 'Añade al menos un plato al menú.'
  if (form.courses.some((course) => course.name.trim() === '' || course.options.length === 0))
    return 'Cada plato del menú necesita un nombre y al menos una opción.'
  const options = form.courses.flatMap((course) => course.options)
  if (options.some((option) => option.variantId === '' || parseSupplement(option.price) === null))
    return 'Cada opción necesita un plato de la carta y un suplemento en euros, como 1,50.'
  if (form.courses.some((course) => hasRepeated(course.options.map((option) => option.variantId))))
    return 'Una opción está repetida en el mismo plato.'
  if (hasRepeated(form.courses.map((course) => course.name.trim().toLowerCase())))
    return 'Dos platos del menú tienen el mismo nombre.'
  return null
}

const textOrNull = (text: string) => text.trim() || null

export const toBundleInput = (form: BundleForm): BundleInput => ({
  name: form.name.trim(),
  description: textOrNull(form.description),
  price_cents: parseEuros(form.price) ?? 0,
  is_active: form.isActive,
  days: form.days,
  starts_at: form.startsAt,
  ends_at: form.endsAt,
  starts_on: form.startsOn || null,
  ends_on: form.endsOn || null,
  translations: perLanguage((locale) => ({
    name: textOrNull(form.texts[locale].name),
    description: textOrNull(form.texts[locale].description),
    courses: form.courses.map((course) => textOrNull(course.names[locale])),
  })),
  courses: form.courses.map((course) => ({
    name: course.name.trim(),
    options: course.options.map((option) => ({
      variant_id: option.variantId,
      price_delta_cents: parseSupplement(option.price) ?? 0,
    })),
  })),
})
