import { ApiError, errorForStatus } from '../../../shared/api/errors'
import { attempt } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'

export type Day = {
  weekday: number
  is_open: boolean
  opens_at: string | null
  closes_at: string | null
  second_opens_at: string | null
  second_closes_at: string | null
}
export type Closure = {
  id: string
  date: string
  closed_all_day: boolean
  opens_at: string | null
  closes_at: string | null
  note: string | null
}
export type NewClosure = Pick<Closure, 'date' | 'closed_all_day' | 'note'> & {
  opens_at?: string
  closes_at?: string
}
export const RULE_KEYS = [
  'min_prep_minutes',
  'last_order_before_close_min',
  'slot_minutes',
  'max_orders_per_slot',
] as const
export type Rules = Record<(typeof RULE_KEYS)[number], number>
export type Pause = {
  id: string
  paused_at: string
  resume_at: string | null
  ended_at: string | null
  reason: string | null
  by: string
}
export type Table = { id?: string; label: string; seats: number | null; is_active: boolean }
export type Zone = { id?: string; name: string; tables: Table[] }
export type Faq = { locale: 'es' | 'gl'; question: string; answer: string; is_published: boolean }
export type DemoCode = {
  id: string
  label: string | null
  max_uses: number | null
  uses: number
  expires_at: string | null
}
export type NewDemoCode = Pick<DemoCode, 'label' | 'max_uses' | 'expires_at'>

export async function call(path: string, method = 'GET', body?: object): Promise<unknown> {
  const response = await attempt(`/api/v1${path}`, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!(response instanceof Response)) throw new ApiError('network')
  if (response.status === 422) throw new ApiError('invalid')
  if (!response.ok) throw errorForStatus(response.status)
  return response.json().catch(() => undefined)
}

type Check = (row: Record<string, unknown>) => boolean

/** The list under `key`, refused as a whole when any row does not have the shape the page draws. */
function listOf<T>(body: unknown, key: string, check: Check): T[] {
  const rows = isRecord(body) ? body[key] : undefined
  if (!Array.isArray(rows) || !rows.every((row) => isRecord(row) && check(row))) {
    throw new ApiError('contract')
  }
  return rows as T[]
}

export const texts = (row: Record<string, unknown>, ...keys: string[]) =>
  keys.every((key) => typeof row[key] === 'string')

export const loadWeek = async () =>
  listOf<Day>(await call('/venue/hours'), 'weekly', (row) => typeof row.is_open === 'boolean')

export const saveWeek = (days: Day[]) => call('/venue/hours', 'PUT', { days })

export const loadClosures = async () =>
  listOf<Closure>(await call('/venue/closures'), 'closures', (row) => texts(row, 'id', 'date'))

export const addClosure = (closure: NewClosure) => call('/venue/closures', 'POST', closure)

export const removeClosure = (id: string) =>
  call(`/venue/closures/${encodeURIComponent(id)}`, 'DELETE')

export async function loadRules(): Promise<Rules> {
  const body = await call('/venue/settings')
  if (!isRecord(body) || !RULE_KEYS.every((key) => typeof body[key] === 'number')) {
    throw new ApiError('contract')
  }
  return Object.fromEntries(RULE_KEYS.map((key) => [key, body[key]])) as Rules
}

export const saveRules = (rules: Rules) => call('/venue/order-rules', 'PATCH', rules)

export const loadPauses = async () =>
  listOf<Pause>(await call('/venue/pauses'), 'pauses', (row) => texts(row, 'id', 'paused_at', 'by'))

export const loadZones = async () =>
  listOf<Zone>(await call('/tables'), 'zones', (row) => Array.isArray(row.tables))

/** Saves the floor and answers it as stored, with the ids of what was new. */
export const saveZones = async (zones: Zone[]) =>
  listOf<Zone>(await call('/tables', 'PUT', { zones }), 'zones', (row) => Array.isArray(row.tables))

export const loadFaqs = async () =>
  listOf<Faq>(await call('/venue/faqs/all'), 'faqs', (row) => texts(row, 'question', 'answer'))

export const saveFaqs = (faqs: Faq[]) => call('/venue/faqs', 'PUT', { faqs })

export const loadCodes = async () =>
  listOf<DemoCode>(await call('/demo-codes'), 'codes', (row) => texts(row, 'id'))

/** Creates a test code. The answer is the only place the code itself ever appears. */
export async function createCode(input: NewDemoCode): Promise<string> {
  const body = await call('/demo-codes', 'POST', input)
  if (!isRecord(body) || typeof body.code !== 'string') throw new ApiError('contract')
  return body.code
}
