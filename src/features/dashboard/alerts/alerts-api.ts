import { isRecord } from '../../auth/device'
import { ask, bodyOf } from '../api/ask'
import { texts } from '../hours/hours-api'

export type AlertEvent =
  'order.created' | 'order.late' | 'stock.low' | 'print.failed' | 'customer.erasure_requested'
export type Channel = 'sound' | 'push'
export type NewRule = {
  event: AlertEvent
  channel: Channel
  threshold_min: number
  enabled: boolean
}
export type AlertRule = NewRule & { id: string; roles: string[] }
export type QuietHours = { from: string; to: string }
export type AlertRules = { rules: AlertRule[]; quiet_hours: QuietHours | null }

const isRule = (row: unknown): row is AlertRule =>
  isRecord(row) &&
  texts(row, 'id', 'event') &&
  (row.channel === 'sound' || row.channel === 'push') &&
  typeof row.threshold_min === 'number' &&
  typeof row.enabled === 'boolean' &&
  Array.isArray(row.roles) &&
  row.roles.every((role) => typeof role === 'string')

const isRules = (body: unknown): body is AlertRules =>
  isRecord(body) &&
  Array.isArray(body.rules) &&
  body.rules.every(isRule) &&
  (body.quiet_hours === null ||
    (isRecord(body.quiet_hours) && texts(body.quiet_hours, 'from', 'to')))

export const loadAlertRules = async () => bodyOf(await ask('/api/v1/alert-rules'), isRules)

export const saveAlertRules = async (rules: NewRule[], quietHours: QuietHours | null) =>
  bodyOf(await ask('/api/v1/alert-rules', 'PUT', { rules, quiet_hours: quietHours }), isRules)
