import { INVITE_MAX_PASSWORD_LENGTH, INVITE_MIN_PASSWORD_LENGTH } from './invite-accept'

// The fixed sentences of the invitation screen. The API's reason codes are mapped here, and a code
// not listed gets the generic sentence, never the server's own text.
export const PASSWORD_LENGTH_MESSAGE = `La contraseña debe tener entre ${INVITE_MIN_PASSWORD_LENGTH} y ${INVITE_MAX_PASSWORD_LENGTH} caracteres.`

const PASSWORD_REASONS: Record<string, string> = {
  too_short: `La contraseña debe tener al menos ${INVITE_MIN_PASSWORD_LENGTH} caracteres.`,
  too_long: `La contraseña puede tener como máximo ${INVITE_MAX_PASSWORD_LENGTH} caracteres.`,
  same_as_email: 'La contraseña no puede ser tu correo.',
  too_common: 'Esa contraseña es demasiado común.',
}
const GENERIC_PASSWORD_REASON = 'La contraseña no es válida.'

export function passwordReasonMessage(code: string): string {
  return Object.hasOwn(PASSWORD_REASONS, code) ? PASSWORD_REASONS[code] : GENERIC_PASSWORD_REASON
}
