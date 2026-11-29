import type { SwitchOutcome } from './switch-person'

/** The fixed message for a switch that failed for a reason the visitor can only retry. */
export const UNAVAILABLE_SWITCH_MESSAGE = 'No pudimos cambiar de persona. Inténtalo de nuevo.'

export type SwitchLanding =
  | { to: 'home' }
  | { to: 'wrong'; attemptsLeft: number | null }
  | { to: 'locked'; until: Date | null }
  | { to: 'cooling'; seconds: number }
  | { to: 'session-ended' }
  | { to: 'failed'; message: string }

export function switchLanding(outcome: SwitchOutcome): SwitchLanding {
  if (outcome.ok) return { to: 'home' }
  switch (outcome.kind) {
    case 'wrong':
      return { to: 'wrong', attemptsLeft: outcome.attemptsLeft }
    case 'locked':
      return { to: 'locked', until: outcome.lockedUntil }
    case 'rate-limited':
      return { to: 'cooling', seconds: outcome.retryAfterSeconds }
    case 'session-ended':
      return { to: 'session-ended' }
    case 'failed':
      return { to: 'failed', message: UNAVAILABLE_SWITCH_MESSAGE }
  }
}

export function attemptsText(left: number | null): string {
  if (left === null) return 'PIN incorrecto.'
  if (left === 1) return 'PIN incorrecto. Te queda 1 intento.'
  return `PIN incorrecto. Te quedan ${left} intentos.`
}

/** The time left of a lock as minutes and seconds, such as 4:52, never below zero. */
export function lockCountdown(until: Date, now: Date): string {
  const total = Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 1000))
  const seconds = String(total % 60).padStart(2, '0')
  return `${Math.floor(total / 60)}:${seconds}`
}

export function lockText(until: Date | null, now: Date): string {
  if (until === null) return 'Demasiados intentos. Entra con tu correo.'
  return `Demasiados intentos. Vuelve a probar en ${lockCountdown(until, now)} o entra con tu correo.`
}

export function initialOf(name: string): string {
  const first = name.trim().charAt(0)
  return first === '' ? '?' : first.toLocaleUpperCase('es-ES')
}
