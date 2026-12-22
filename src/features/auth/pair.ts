import { attempt } from '../../shared/api/http'
import { isRecord, retryAfterSeconds } from './device'
import { PAIR_ROUTE } from './routes'

// The pairing call: the six digits the panel shows, in the body. The device cookie comes back
// with the answer; the page never reads a token and never keeps the code.
export const PAIR_PATH = '/api/v1/devices/pair'
export const PAIR_CODE_LENGTH = 6

const PAIR_CODE = /^[0-9]{6}$/
const MAX_NAME_LENGTH = 120
// The name a tablet gets when nobody has named it yet.
const UNNAMED_TABLET = 'Esta tablet'

export function isPairCode(value: string): boolean {
  return PAIR_CODE.test(value)
}

const PAIR_FRAGMENT = /^#code=([0-9]{6})$/

/** The tablet's address with the code in the fragment, which the browser never sends to a server. */
export function pairingLinkFor(origin: string, baseUrl: string, code: string): string {
  return `${origin}${baseUrl.replace(/\/$/, '')}${PAIR_ROUTE}#code=${code}`
}

/** The six digits of a pairing link's fragment, or null for anything else. */
export function codeFromHash(hash: string): string | null {
  return PAIR_FRAGMENT.exec(hash)?.[1] ?? null
}

export type PairOutcome =
  | { ok: true; deviceName: string; isDisplay?: true }
  | { ok: false; kind: 'invalid' | 'expired' | 'network' | 'server' }
  | { ok: false; kind: 'rate-limited'; retryAfterSeconds: number }

export async function pairDevice(code: string): Promise<PairOutcome> {
  if (!isPairCode(code)) return { ok: false, kind: 'invalid' }
  const response = await attempt(PAIR_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  if (response === 'network' || response === 'timeout') return { ok: false, kind: 'network' }
  if (response.status === 201) return pairedOutcome(response)
  if (response.status === 400) return { ok: false, kind: 'invalid' }
  if (response.status === 410) return { ok: false, kind: 'expired' }
  if (response.status === 429) {
    return { ok: false, kind: 'rate-limited', retryAfterSeconds: retryAfterSeconds(response) }
  }
  return { ok: false, kind: 'server' }
}

async function pairedOutcome(response: Response): Promise<PairOutcome> {
  const body = await response.json().catch(() => undefined)
  if (!isRecord(body) || !isRecord(body.device)) return { ok: false, kind: 'server' }
  const deviceName = nameOf(body.device.name)
  if (body.device.kind === 'display_screen') return { ok: true, deviceName, isDisplay: true }
  return { ok: true, deviceName }
}

function nameOf(name: unknown): string {
  const usable = typeof name === 'string' && name !== '' && name.length <= MAX_NAME_LENGTH
  return usable ? name : UNNAMED_TABLET
}
