import { ApiError } from '../../../shared/api/errors'
import { AUTH_PATH } from '../../../shared/api/http'
import { isRecord } from '../../auth/device'
import { ask, bodyOf, explain } from '../api/ask'
import { texts } from '../hours/hours-api'

export type Passkey = {
  id: string
  label: string
  created_at: string
  last_used_at: string | null
}
export type Protection = {
  totp_enabled: boolean
  recovery_codes_left: number
  passkeys: Passkey[]
}
/** A code of the app, or a recovery code when the phone is lost. */
export type Factor = { code: string } | { recovery_code: string }
export type Enrolment = { secret: string; otpauth_url: string }

const MFA = '/api/v1/me/mfa'
const PASSKEYS = '/api/v1/me/passkeys'
/** The same set-up during the sign-in of an owner, before there is a session. */
const SIGN_IN = `${AUTH_PATH}/second-factor`
const REFUSALS = {
  invalid_code: 'El código no es válido. Comprueba la hora de tu móvil.',
  pin_session_not_allowed: 'Has entrado con PIN. Entra con tu correo para cambiar la seguridad.',
  already_enabled: 'La verificación ya estaba activa. Vuelve a cargar la página.',
  not_enrolled: 'Empieza otra vez: el código QR ya no sirve.',
  invalid_passkey: 'No pudimos guardar esta llave. Inténtalo de nuevo.',
  passkey_taken: 'Esta llave ya está guardada.',
  last_factor:
    'Tu cuenta necesita un segundo paso. Añade otro antes de quitar el último que te queda.',
  not_found: 'Esa llave ya no existe. Vuelve a cargar la página.',
}

const isPasskey = (row: unknown): row is Passkey =>
  isRecord(row) &&
  texts(row, 'id', 'label', 'created_at') &&
  (row.last_used_at === null || typeof row.last_used_at === 'string')

const isProtection = (body: unknown): body is Protection =>
  isRecord(body) &&
  typeof body.totp_enabled === 'boolean' &&
  typeof body.recovery_codes_left === 'number' &&
  Array.isArray(body.passkeys) &&
  body.passkeys.every(isPasskey)

const isEnrolment = (body: unknown): body is Enrolment =>
  isRecord(body) && texts(body, 'secret', 'otpauth_url')

const isCodes = (body: unknown): body is { recovery_codes: string[] } =>
  isRecord(body) &&
  Array.isArray(body.recovery_codes) &&
  body.recovery_codes.every((code) => typeof code === 'string')

const isEmpty = (body: unknown): body is undefined => body === undefined

async function change<T>(
  path: string,
  isBody: (body: unknown) => body is T,
  body?: object,
  method = 'POST',
): Promise<T> {
  const answer = await ask(path, method, body)
  explain(answer, REFUSALS)
  return bodyOf(answer, isBody)
}

export const loadProtection = async () => bodyOf(await ask(MFA), isProtection)

/** The secret for the authenticator app. It is on once a code is confirmed. */
export const startTotp = () => change(`${MFA}/totp`, isEnrolment)

/** Turns the second step on. The recovery codes are only in this answer. */
export const confirmTotp = async (code: string) =>
  (await change(`${MFA}/totp/confirm`, isCodes, { code })).recovery_codes

export const startTotpAtSignIn = () => change(`${SIGN_IN}/totp`, isEnrolment)

export const confirmTotpAtSignIn = async (code: string) =>
  (await change(`${SIGN_IN}/totp/confirm`, isCodes, { code })).recovery_codes

export const disableTotp = (factor: Factor) => change(`${MFA}/totp/disable`, isEmpty, factor)

/** Ten new recovery codes. The old ones stop working. */
export const renewCodes = async (factor: Factor) =>
  (await change(`${MFA}/recovery-codes`, isCodes, factor)).recovery_codes

export const removePasskey = (id: string) =>
  change(`${PASSKEYS}/${encodeURIComponent(id)}`, isEmpty, undefined, 'DELETE')

/** Asks this device for a new passkey. */
async function createPasskey(path: string): Promise<object> {
  const options = await change(`${path}/options`, isRecord)
  const credential = await navigator.credentials
    .create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
        options as unknown as PublicKeyCredentialCreationOptionsJSON,
      ),
    })
    .catch((error: unknown) => {
      const known = error instanceof DOMException && error.name === 'InvalidStateError'
      throw new Error(
        known
          ? 'Este dispositivo ya tiene una llave tuya.'
          : 'No se ha completado: has cancelado o el tiempo se ha agotado.',
      )
    })
  if (!credential) throw new ApiError('contract')
  return (credential as PublicKeyCredential).toJSON()
}

/** Saves a new passkey of this device. The first factor of an account brings its recovery codes. */
export async function addPasskey(label: string): Promise<string[]> {
  const response = await createPasskey(PASSKEYS)
  const saved = await change(PASSKEYS, isPasskey, { label, response })
  return isCodes(saved) ? saved.recovery_codes : []
}

export async function addPasskeyAtSignIn(label: string): Promise<string[]> {
  const response = await createPasskey(`${SIGN_IN}/passkey`)
  return (await change(`${SIGN_IN}/passkey`, isCodes, { label, response })).recovery_codes
}
