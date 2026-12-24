import { API_BASE, attempt } from '../../shared/api/http'

const PASSKEY_PATH = `${API_BASE}/auth/passkey`

export type PasskeyState = 'waiting' | 'cancelled' | 'refused' | 'unavailable'

export const PASSKEY_FAILURES: Record<Exclude<PasskeyState, 'waiting'>, string> = {
  cancelled: 'Has cancelado o el tiempo se ha agotado.',
  refused: 'Esta llave no abre ninguna cuenta del equipo. Entra con tu correo.',
  unavailable: 'No pudimos conectar con el servidor. Inténtalo de nuevo en unos minutos.',
}

/** Whether this browser can create and use passkeys. */
export const canUsePasskeys = () =>
  typeof window.PublicKeyCredential?.parseRequestOptionsFromJSON === 'function'

/** Asks this device to sign with one of its passkeys. Null when the person cancels or the time runs out. */
async function askDevice(options: unknown): Promise<PublicKeyCredential | null> {
  try {
    const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(
      options as PublicKeyCredentialRequestOptionsJSON,
    )
    return (await navigator.credentials.get({ publicKey })) as PublicKeyCredential | null
  } catch {
    return null
  }
}

/** Signs in with a passkey of this device. The session is the cookies of the API. */
export async function signInWithPasskey(): Promise<'done' | Exclude<PasskeyState, 'waiting'>> {
  const options = await attempt(`${PASSKEY_PATH}/options`, { method: 'POST' })
  if (!(options instanceof Response) || !options.ok) return 'unavailable'
  const credential = await askDevice(await options.json())
  if (!credential) return 'cancelled'
  const answer = await attempt(PASSKEY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ response: credential.toJSON() }),
  })
  if (!(answer instanceof Response) || answer.status >= 500) return 'unavailable'
  return answer.ok ? 'done' : 'refused'
}
