import { vi } from 'vitest'
import { json } from './bar-api'

export { json }

const table = (label: string, is_active = true) => ({
  id: `table-${label}`,
  label,
  seats: 4,
  is_active,
})

/** Two zones with eight tables, all in use. */
export const FLOOR = [
  { id: 'zone-1', name: 'Terraza', tables: ['1', '2', '3', '4', '5'].map((n) => table(n)) },
  { id: 'zone-2', name: 'Interior', tables: ['6', '7', '8'].map((n) => table(n)) },
]

/** One zone with two tables in use and one put away. */
export const PARTLY_USED = [
  { id: 'zone-1', name: 'Terraza', tables: [table('1'), table('2', false), table('3')] },
]

export const tokenFor = (label: string) => label.padStart(32, 'a')

export const qrFor = (label: string) => ({
  table_id: `table-${label}`,
  table_label: label,
  token: tokenFor(label),
  url: `https://public.bp.localhost/carta#mesa=${tokenFor(label)}`,
})

type Answer = () => Response | Promise<Response>

const QR_PATH = /^POST \/api\/v1\/tables\/table-(\w+)\/qr$/

/** Answers by "METHOD path"; every table answers its own code. Returns the fetch mock. */
export function stubTablesApi(zones: object[] = FLOOR, overrides: Record<string, Answer> = {}) {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`
    if (overrides[key]) return overrides[key]()
    if (key === 'GET /api/v1/tables') return json({ zones })()
    const label = QR_PATH.exec(key)?.[1]
    return label ? json(qrFor(label), 201)() : new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', fetcher)
  document.cookie = 'bp_csrf=test'
  return fetcher
}

/** The labels of the tables a code was asked for, in order. */
export const askedFor = (fetcher: ReturnType<typeof stubTablesApi>) =>
  fetcher.mock.calls.flatMap(([url, init]) => {
    const label = QR_PATH.exec(`${init?.method ?? 'GET'} ${url}`)?.[1]
    return label ? [label] : []
  })
