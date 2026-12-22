import { ApiError } from '../../../shared/api/errors'

const REFUSALS: Record<string, string> = {
  product_unavailable: 'Ese plato ya no está disponible.',
  modifier_unavailable: 'Una opción elegida ya no está disponible.',
  modifier_choices: 'Revisa las opciones elegidas de ese plato.',
  bundle_not_served: 'Ese menú no se sirve a esta hora.',
  ticket_closed: 'La cuenta ya está cerrada.',
  stale_version: 'Otro dispositivo cambió esta línea. Se ha actualizado la cuenta.',
  nothing_to_send: 'No hay platos nuevos para enviar.',
  not_found: 'La cuenta ya no existe.',
}

/** The sentence for a refusal code of the ordering service. */
export const refusalText = (code: string) =>
  REFUSALS[code] ?? 'No se pudo guardar. Inténtalo de nuevo.'

/** The sentence for a call that failed: no connection, or any other error. */
export function failureText(error: unknown): string {
  if (error instanceof ApiError && error.kind === 'network') {
    return 'Sin conexión. Inténtalo de nuevo.'
  }
  return 'No se pudo guardar. Inténtalo de nuevo.'
}

export const isExpired = (error: unknown) =>
  error instanceof ApiError && error.kind === 'unauthorized'
