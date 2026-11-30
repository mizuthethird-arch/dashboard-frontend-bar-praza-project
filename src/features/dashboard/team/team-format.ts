import { validateEmail } from '../../auth/validation'
import { MAX_NAME_LENGTH, type Failed, type Member, type Refusal, type Role } from './team'

const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const
const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const

/** The filter value that keeps every role, or every person whatever their account state. */
export const ALL = 'all'

export type MemberFilter = { query: string; roleId: string; status: 'all' | 'active' | 'inactive' }

const twoDigits = (value: number) => String(value).padStart(2, '0')

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** When a person was last seen: Nunca, the clock time today, or the day and the clock time before. */
export function lastAccessText(lastAccessAt: Date | null, now: Date): string {
  if (lastAccessAt === null) return 'Nunca'
  const time = `${twoDigits(lastAccessAt.getHours())}:${twoDigits(lastAccessAt.getMinutes())}`
  if (isSameDay(lastAccessAt, now)) return `Hoy ${time}`
  const day = `${WEEKDAYS[lastAccessAt.getDay()]} ${lastAccessAt.getDate()} ${MONTHS[lastAccessAt.getMonth()]}`
  return `${day} ${time}`
}

/** The initials in the avatar: the first letter of the first two words. */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase()
}

/** The first word of a name, as the page calls a person in a sentence. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0]
}

export function statusLabel(member: Member): string {
  return member.active ? 'Activo' : 'Desactivado'
}

/** The PIN state of a person. A locked PIN is shown before the missing PIN. */
export function pinLabel(member: Member): string {
  if (member.pinLocked) return 'Bloqueado'
  return member.hasPin ? 'PIN listo' : 'Sin PIN'
}

function counted(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** The line above the table: how many people the venue has, and how many of them are active. */
export function summaryText(members: readonly Member[]): string {
  const active = members.filter((member) => member.active).length
  return `Personal · ${counted(members.length, 'persona', 'personas')} · ${counted(active, 'activa', 'activas')}`
}

/** The people the search and the two choices keep. A search is matched to a name or an email. */
export function filterMembers(members: readonly Member[], filter: MemberFilter): Member[] {
  const query = filter.query.trim().toLocaleLowerCase('es')
  return members.filter((member) => {
    const matchesText =
      query === '' ||
      member.name.toLocaleLowerCase('es').includes(query) ||
      member.email.toLocaleLowerCase('es').includes(query)
    const matchesRole = filter.roleId === ALL || member.role.id === filter.roleId
    const matchesStatus = filter.status === ALL || member.active === (filter.status === 'active')
    return matchesText && matchesRole && matchesStatus
  })
}

/**
 * The roles a person can be given: never the owner's, which the developer sets. A person who
 * already holds the owner role keeps it in their own list, so their form still shows it.
 */
export function assignableRoles(roles: readonly Role[], currentRoleId?: string): Role[] {
  return roles.filter((role) => role.key !== 'owner' || role.id === currentRoleId)
}

/** The role an invitation starts with: the first one it can be given. */
export function defaultRoleOf(roles: readonly Role[]): Role | undefined {
  return assignableRoles(roles)[0]
}

/** The message for a name that cannot be invited, or null when it can. */
export function nameMessage(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed === '') return 'Escribe el nombre de la persona.'
  if (trimmed.length > MAX_NAME_LENGTH)
    return `El nombre puede tener hasta ${MAX_NAME_LENGTH} caracteres.`
  return null
}

/** The message for an email that cannot be invited, or null when the page can send it. */
export function emailMessage(email: string): string | null {
  const check = validateEmail(email)
  return check.ok ? null : check.message
}

const REFUSAL_COPY: Record<Refusal, string> = {
  invalid: 'Revisa los datos de la persona.',
  already_staff: 'Esa persona ya tiene acceso.',
  role_not_found: 'Ese rol ya no existe. Recarga la página.',
  last_owner: 'Tiene que quedar al menos un encargado activo.',
  weak_pin: 'El PIN no es válido.',
}

/** The words for a call that did not work: the copy of its refusal, or else the copy of its error. */
export function messageOf(failure: Failed): string {
  return failure.refusal ? REFUSAL_COPY[failure.refusal] : failure.error.message
}
