import { attempt } from '../../shared/api/http'
import { isRecord } from '../auth/device'

export type DisplayBoard = { preparing: string[]; ready: string[] }

/** Tells the API this TV is on. The answer renews the short access that reads the numbers. */
export async function wakeDisplay(): Promise<'ok' | 'unpaired' | 'failed'> {
  const response = await attempt('/api/v1/devices/heartbeat', { method: 'POST' })
  if (!(response instanceof Response)) return 'failed'
  if (response.status === 401) return 'unpaired'
  return response.ok ? 'ok' : 'failed'
}

const isNumbers = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/** The numbers on the board, or undefined when they could not be read. */
export async function loadDisplay(): Promise<DisplayBoard | undefined> {
  const response = await attempt('/api/v1/display/ready', { cache: 'no-store' })
  if (!(response instanceof Response) || !response.ok) return undefined
  const body: unknown = await response.json().catch(() => undefined)
  if (!isRecord(body) || !isNumbers(body.preparing) || !isNumbers(body.ready)) return undefined
  return { preparing: body.preparing, ready: body.ready }
}
