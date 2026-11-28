import { UNAVAILABLE_MESSAGE } from './api'
import type { AcceptOutcome } from './invite-accept'
import type { DetailsOutcome, InviteDetails } from './invite-details'
import { passwordReasonMessage } from './invite-messages'
import { RATE_LIMIT_LINK_MESSAGE, SERVER_ERROR_MESSAGE } from './magic-link'
import { pinReasonMessage } from './pin-set'

export type DetailsLanding =
  | { to: 'name'; details: InviteDetails }
  | { to: 'expired'; details: InviteDetails }
  | { to: 'closed'; screen: 'invalid' }
  | { to: 'unavailable'; message: string }

const DETAILS_FAILURE_MESSAGES = {
  'rate-limited': RATE_LIMIT_LINK_MESSAGE,
  network: UNAVAILABLE_MESSAGE,
  server: SERVER_ERROR_MESSAGE,
} as const

// An open invitation goes on to the name. A used one is shown the same as an expired one.
export function detailsLanding(outcome: DetailsOutcome): DetailsLanding {
  if (!outcome.ok) {
    if (outcome.kind === 'invalid') return { to: 'closed', screen: 'invalid' }
    return { to: 'unavailable', message: DETAILS_FAILURE_MESSAGES[outcome.kind] }
  }
  if (outcome.details.state === 'open') return { to: 'name', details: outcome.details }
  return { to: 'expired', details: outcome.details }
}

export type AcceptLanding =
  | { to: 'success'; displayName: string }
  | { to: 'pin'; reasons: string[] }
  | { to: 'password'; reasons: string[] }
  | { to: 'closed'; screen: 'expired' | 'invalid' | 'no-access' }
  | { to: 'pin-toast'; message: string }

/** A refused PIN or a failed connection keeps the password for a retry. */
export function keepsPassword(outcome: AcceptOutcome): boolean {
  if (outcome.ok) return false
  if (outcome.kind === 'weak') return outcome.field === 'pin'
  return outcome.kind === 'rate-limited' || outcome.kind === 'network' || outcome.kind === 'server'
}

export function landingFor(outcome: AcceptOutcome): AcceptLanding {
  if (outcome.ok) return { to: 'success', displayName: outcome.session.user.displayName }
  if (outcome.kind === 'weak') {
    return outcome.field === 'pin'
      ? { to: 'pin', reasons: outcome.reasons.map(pinReasonMessage) }
      : { to: 'password', reasons: outcome.reasons.map(passwordReasonMessage) }
  }
  if (outcome.kind === 'rate-limited') return { to: 'pin-toast', message: RATE_LIMIT_LINK_MESSAGE }
  if (outcome.kind === 'network') return { to: 'pin-toast', message: UNAVAILABLE_MESSAGE }
  if (outcome.kind === 'server') return { to: 'pin-toast', message: SERVER_ERROR_MESSAGE }
  if (outcome.kind === 'expired') return { to: 'closed', screen: 'expired' }
  if (outcome.kind === 'no-access') return { to: 'closed', screen: 'no-access' }
  return { to: 'closed', screen: 'invalid' }
}
