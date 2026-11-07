// Client-side input checks: a UX layer, never the security boundary (the server
// validates again). They keep malformed and hostile-looking values out of the sign-in
// flow and answer with fixed, generic messages that reveal nothing about accounts.

export const MIN_PASSWORD_LENGTH = 12
export const MAX_PASSWORD_LENGTH = 128
export const MAX_EMAIL_LENGTH = 254

export const EMAIL_ERROR = 'Introduce un correo electrónico válido.'
export const PASSWORD_SHORT_ERROR = `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
export const PASSWORD_INVALID_ERROR = 'La contraseña no es válida.'

export type FieldResult = { ok: true } | { ok: false; message: string }

// C0 controls (null byte, newline, escape...) and DEL.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

// Plain addresses only: no quotes, angle brackets, spaces or comments.
const EMAIL = /^(?!.*\.\.)[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/

const INVALID_EMAIL: FieldResult = { ok: false, message: EMAIL_ERROR }

export function validateEmail(value: string): FieldResult {
  // Tested on the raw value: trimming must not hide a trailing newline or tab.
  if (CONTROL_CHARACTERS.test(value)) return INVALID_EMAIL
  const email = value.trim()
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH) return INVALID_EMAIL
  return EMAIL.test(email) ? { ok: true } : INVALID_EMAIL
}

export function validatePassword(value: string): FieldResult {
  if (CONTROL_CHARACTERS.test(value) || value.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, message: PASSWORD_INVALID_ERROR }
  }
  if (value.length < MIN_PASSWORD_LENGTH) return { ok: false, message: PASSWORD_SHORT_ERROR }
  return { ok: true }
}
