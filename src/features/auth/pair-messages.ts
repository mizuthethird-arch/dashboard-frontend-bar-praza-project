import { UNAVAILABLE_MESSAGE } from './api'
import { SERVER_ERROR_MESSAGE } from './magic-link'
import type { PairOutcome } from './pair'

export const INVALID_CODE_MESSAGE = 'Código no válido. Revisa los seis dígitos del panel.'
export const EXPIRED_CODE_MESSAGE =
  'El código ha caducado o ya se ha usado. Pide uno nuevo en el panel.'

/** What the pairing screen says after a refusal: a fixed message, a countdown, or a failure. */
export type PairNotice =
  | { kind: 'invalid' }
  | { kind: 'expired' }
  | { kind: 'cooling'; seconds: number }
  | { kind: 'failed'; message: string }

export function noticeFor(outcome: Exclude<PairOutcome, { ok: true }>): PairNotice {
  switch (outcome.kind) {
    case 'invalid':
      return { kind: 'invalid' }
    case 'expired':
      return { kind: 'expired' }
    case 'rate-limited':
      return { kind: 'cooling', seconds: outcome.retryAfterSeconds }
    case 'network':
      return { kind: 'failed', message: UNAVAILABLE_MESSAGE }
    case 'server':
      return { kind: 'failed', message: SERVER_ERROR_MESSAGE }
  }
}

export function noticeText(notice: PairNotice): string {
  switch (notice.kind) {
    case 'invalid':
      return INVALID_CODE_MESSAGE
    case 'expired':
      return EXPIRED_CODE_MESSAGE
    case 'cooling':
      return `Demasiados intentos. Vuelve a intentarlo en ${notice.seconds} s.`
    case 'failed':
      return notice.message
  }
}
