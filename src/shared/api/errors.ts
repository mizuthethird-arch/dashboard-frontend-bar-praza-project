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
