import { reportSessionExpired } from './session-expired'

export type ApiErrorKind =
  'unauthorized' | 'forbidden' | 'network' | 'server' | 'contract' | 'invalid' | 'rate-limited'

/** A failed call. Its message is fixed per kind: the server's own text never reaches the page. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind

  constructor(kind: ApiErrorKind) {
    super(MESSAGES[kind])
    this.name = 'ApiError'
    this.kind = kind
  }
}

const MESSAGES: Record<ApiErrorKind, string> = {
  unauthorized: 'La sesión ha caducado.',
  forbidden: 'No tienes permiso para esta acción.',
  network: 'No pudimos conectar con el servidor.',
  server: 'El servidor no ha podido responder.',
  contract: 'La respuesta del servidor no es válida.',
  invalid: 'Revisa los datos del dispositivo.',
  'rate-limited': 'Demasiados intentos. Vuelve a intentarlo más tarde.',
}

/** The error a call answered with this status stands for. A status the page does not know is a server failure. */
export function errorForStatus(status: number): ApiError {
  if (status === 401) return unauthorizedError()
  if (status === 403) return new ApiError('forbidden')
  if (status === 429) return new ApiError('rate-limited')
  return new ApiError('server')
}

/** The error of a call that answered 401, after reporting the expiry once. */
export function unauthorizedError(): ApiError {
  reportSessionExpired()
  return new ApiError('unauthorized')
}
