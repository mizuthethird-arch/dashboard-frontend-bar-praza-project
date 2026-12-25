import { ApiError, errorForStatus } from './errors'
import { attempt, errorDetail } from './http'

/** The refusals a person can act on, by the code of the API. */
const REFUSALS: Record<string, string> = {
  feature_disabled: 'Esta función está desactivada.',
  ai_daily_limit: 'Se llegó al límite de textos de hoy. Escríbelo a mano.',
  ai_unavailable: 'Ahora no se puede proponer un texto. Escríbelo a mano.',
  nothing_to_translate: 'El plato no tiene descripción que traducir.',
  already_accepted: 'Este texto ya se aceptó.',
  already_rejected: 'Ya se rechazó.',
  already_confirmed: 'Esta factura ya se confirmó.',
  already_received: 'Este pedido ya se recibió.',
  not_sent: 'Este pedido aún no se ha enviado.',
  no_contact: 'El proveedor no tiene ese contacto.',
  send_failed: 'No se pudo enviar. Copia el texto y envíalo tú.',
  unknown_order: 'Ese pedido ya no existe.',
  unknown_item: 'Un artículo ya no existe.',
  wrong_supplier: 'Un artículo es de otro proveedor.',
  file_missing: 'El archivo no llegó. Súbelo otra vez.',
  file_too_large: 'El archivo pasa de 8 MB.',
  invalid_file: 'El archivo no es una foto ni un PDF válido.',
  provider_unavailable: 'El canal no responde ahora. Inténtalo en unos minutos.',
  url_not_allowed: 'La dirección tiene que ser https y pública.',
  too_many_subscriptions: 'Ya hay demasiados endpoints. Quita alguno antes.',
  rating_too_low: 'Solo se pide reseña a quien valoró 4 o 5.',
  no_consent: 'Este cliente no acepta mensajes del bar.',
  already_requested: 'Ya se le pidió una reseña en los últimos 90 días.',
  no_open_shift: 'Abre el turno antes de cobrar la tarjeta.',
  payments_unavailable: 'No se pudo apuntar el cobro. La tarjeta no ha cambiado.',
  gift_card_invalid: 'Ese código no es válido o ha caducado.',
  gift_card_spent: 'Esa tarjeta ya no tiene saldo.',
  nothing_to_pay: 'Ya no queda nada por cobrar.',
  order_cancelled: 'El pedido está cancelado.',
  split_open: 'Hay una división abierta. Cobra sus partes o cancélala antes.',
  closed_hours: 'El bar está cerrado a esa hora.',
  invalid_transition: 'Otra persona ya cambió esta reserva.',
  venue_unavailable: 'No se pudo comprobar el horario. Inténtalo de nuevo.',
  job_running: 'El cierre ya está en marcha.',
  duplicate_barcode: 'Otro artículo tiene ese código de barras.',
}

/** Longer than the 15 seconds after which the gateway answers for a slow provider. */
const TIMEOUT_MS = 16_000

type Call = { method?: string; body?: object; idempotencyKey?: string }

/** Calls a route under /api/v1 and answers its JSON. A refusal the person can act on throws its words. */
export async function callService(path: string, call: Call = {}): Promise<unknown> {
  const { method = 'GET', body, idempotencyKey } = call
  const init = {
    method,
    cache: 'no-store' as const,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    ...(body && { body: JSON.stringify(body) }),
  }
  const response = await attempt(`/api/v1${path}`, init, TIMEOUT_MS)
  if (!(response instanceof Response)) throw new ApiError('network')
  const answer: unknown = await response.json().catch(() => undefined)
  if (response.ok) return answer
  const code = errorDetail(answer, 'code')
  if (typeof code === 'string' && Object.hasOwn(REFUSALS, code)) throw new Error(REFUSALS[code])
  if (response.status === 400 || response.status === 422) throw new ApiError('invalid')
  throw errorForStatus(response.status)
}

/** Gives the same key to a repeated request and a new one to a changed request, so a retry counts once. */
export function createRequestKeys() {
  let last = ''
  let key = ''
  return {
    keyFor(request: object): string {
      const text = JSON.stringify(request)
      if (text !== last) {
        last = text
        key = crypto.randomUUID()
      }
      return key
    },
    done() {
      last = ''
    },
  }
}
