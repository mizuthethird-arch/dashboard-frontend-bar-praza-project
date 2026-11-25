import { clearMailbox, readLink } from '../helpers/mailpit'
import { baseCookieName } from './support'

const AUTH_URL = `${process.env.API_URL ?? 'http://127.0.0.1:3000/'}api/v1/staff/auth`
const PANEL_ORIGIN = process.env.PANEL_ORIGIN ?? 'http://127.0.0.1:4174'

/**
 * Sets the password of a staff account through the API: asks for the reset mail, reads its
 * link from Mailpit and spends it. A spec uses it to put a development password back, so a
 * failed run never leaves an account that the other specs cannot sign in to.
 */
export async function setPasswordThroughApi(email: string, password: string): Promise<void> {
  const csrf = await fetch(`${AUTH_URL}/csrf`)
  const pairs = csrf.headers.getSetCookie().map((entry) => entry.split(';')[0])
  const cookie = pairs.join('; ')
  const token = pairs.find((pair) => baseCookieName(pair.split('=')[0]) === 'bp_csrf') ?? ''
  const headers = {
    'Content-Type': 'application/json',
    Cookie: cookie,
    Origin: PANEL_ORIGIN,
    'X-CSRF-Token': decodeURIComponent(token.split('=')[1] ?? ''),
  }

  await clearMailbox()
  const forgot = await fetch(`${AUTH_URL}/password/forgot`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email }),
  })
  if (forgot.status !== 202) throw new Error(`password/forgot answered ${forgot.status}`)

  const resetToken = new URL(await readLink(email)).hash.replace('#token=', '')
  const reset = await fetch(`${AUTH_URL}/password/reset`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ token: resetToken, new_password: password }),
  })
  if (reset.status !== 204) throw new Error(`password/reset answered ${reset.status}`)
}
