import { PROFILE_TEXTS, type Profile, type ProfileChange, type ProfileText } from './venue'

export type BarForm = Record<ProfileText | 'name' | 'country' | 'default_locale', string>
export type BarErrors = Partial<Record<keyof BarForm, string>>

const FIELDS = ['name', ...PROFILE_TEXTS, 'country', 'default_locale'] as const
const LINKS = ['maps_url', 'instagram_url', 'facebook_url'] as const

export function toForm(profile: Profile): BarForm {
  return Object.fromEntries(FIELDS.map((key) => [key, profile[key] ?? ''])) as BarForm
}

/** The phone as the API keeps it. A nine-digit number is taken as Spanish. */
export function normalPhone(value: string): string {
  const digits = value.replace(/[\s().-]/g, '')
  return /^\d{9}$/.test(digits) ? `+34${digits}` : digits
}

function valueOf(form: BarForm, key: keyof BarForm): string {
  return key === 'phone_e164' ? normalPhone(form[key]) : form[key].trim()
}

/** Only what differs from the saved profile; an emptied field is sent as null. */
export function changesOf(form: BarForm, profile: Profile): ProfileChange {
  const changed = FIELDS.filter((key) => valueOf(form, key) !== (profile[key] ?? ''))
  return Object.fromEntries(changed.map((key) => [key, valueOf(form, key) || null]))
}

export function errorsOf(form: BarForm): BarErrors {
  const errors: BarErrors = {}
  if (form.name.trim() === '') errors.name = 'Escribe el nombre del bar.'
  const phone = normalPhone(form.phone_e164)
  if (phone !== '' && !/^\+[1-9]\d{6,14}$/.test(phone)) {
    errors.phone_e164 = 'Escribe un teléfono válido, por ejemplo 600 111 222.'
  }
  for (const key of LINKS) {
    const link = form[key].trim()
    if (link !== '' && !/^https:\/\/\S+$/.test(link)) {
      errors[key] = 'Pega el enlace completo que empieza por https://'
    }
  }
  return errors
}
