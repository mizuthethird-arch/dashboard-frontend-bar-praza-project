/** The signed-in staff member, as GET /api/v1/staff/auth/me describes them. */
export type Me = {
  staffId: string
  displayName: string
  role: string
  permissions: readonly string[]
  hasPin: boolean | undefined
}

type Json = Record<string, unknown>

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value === '' || value.length > max) {
    throw new Error(`me.${field} is not valid text`)
  }
  return value
}

function permissionsOf(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error('me.permissions is not a list of text')
  }
  return [...value]
}

function hasPinOf(value: unknown): boolean | undefined {
  if (value === undefined || typeof value === 'boolean') return value
  throw new Error('me.has_pin is not a boolean')
}

/** Reads a GET /me body by the identity contract. Throws when the body breaks it. */
export function parseMe(body: unknown): Me {
  if (!isRecord(body)) throw new Error('me is not an object')
  return {
    staffId: text(body.staff_id, 'staff_id', 64),
    displayName: text(body.display_name, 'display_name', 120),
    role: text(body.role, 'role', 32),
    permissions: permissionsOf(body.permissions),
    hasPin: hasPinOf(body.has_pin),
  }
}

/** Like parseMe, but answers undefined for a body that breaks the contract. */
export function readMe(body: unknown): Me | undefined {
  try {
    return parseMe(body)
  } catch {
    return undefined
  }
}
