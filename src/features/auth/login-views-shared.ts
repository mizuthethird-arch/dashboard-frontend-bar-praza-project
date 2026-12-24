import { CONTROL } from './controls'
import { NO_ACCESS_MESSAGE } from './magic-link'
import type { FieldResult } from './validation'

export const WORDMARK_LETTERS = 'PRAZA'.split('')

export const SECONDARY_BUTTON = `${CONTROL} cursor-not-allowed border-[length:var(--line-hair)] border-dashed border-ink-muted bg-paper text-ink-muted`

// How long Reenviar waits before a second link can be asked for.
export const RESEND_COOLDOWN_SECONDS = 60

export const SENT_MESSAGE =
  'Te hemos enviado un código y un enlace. Introduce el código o pulsa el enlace.'

export const CODE_LENGTH = 6

export const RESET_SENT_MESSAGE =
  'Si el email pertenece al equipo, te hemos enviado un enlace para crear una contraseña nueva.'

export const FIELD =
  'min-h-[var(--control-min-height)] w-full border-[length:var(--line-hair)] border-ink bg-paper px-4 py-3 text-ink [font:var(--text-body)] placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink'

export const PIN_HELP_ID = 'login-pin-help'

export type View =
  | 'options'
  | 'pin'
  | 'forget'
  | 'forgot-pin'
  | 'email'
  | 'second-factor'
  | 'passkey'
  | 'magic'
  | 'sent'
  | 'reset'
  | 'reset-sent'
  | 'lock'
  | 'loading'
  | 'google'

// The waiting views stand alone: no theme toggle, no way back mid sign-in.
export const WAITING_VIEWS: View[] = ['lock', 'loading', 'google']

export type Motion = 'rest' | 'leave' | 'enter'

// Must match --panel-duration in tokens.css: the new panel mounts when the old one
// has finished leaving.
export const PANEL_LEAVE_MS = 240

export type HeadingRef = React.RefObject<HTMLHeadingElement | null>

export const FIELD_INVALID = 'border-vino focus-visible:outline-vino'

// Without matchMedia the motion preference is unknown, so nothing animates.
export const canAnimate = () =>
  typeof window.matchMedia === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function errorOf(result: FieldResult) {
  return result.ok ? undefined : result.message
}

// Validation is a UX layer: the browser's own bubbles are off (noValidate) so every
// message is ours, fixed and generic. The submit is always cancelled here.
export function readField(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name))
}

export function focusField(form: HTMLFormElement, name: string) {
  ;(form.elements.namedItem(name) as HTMLInputElement | null)?.focus()
}

// What the code screen shows: the boxes while a code can be typed, or the state that ends it.
export type CodeState = 'open' | 'expired' | 'no-access'

export const CODE_STATE_TITLE: Record<Exclude<CodeState, 'open'>, string> = {
  expired: 'El código ha caducado.',
  'no-access': NO_ACCESS_MESSAGE,
}
